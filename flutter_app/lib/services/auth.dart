import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:google_sign_in/google_sign_in.dart';

import 'google_desktop.dart';

class Profile {
  const Profile({
    required this.uid,
    this.name,
    this.email,
    this.photoUrl,
    this.hasPassword = false,
    this.createdAt,
  });

  final String uid;
  final String? name;
  final String? email;
  final String? photoUrl;
  final bool hasPassword;
  final DateTime? createdAt;

  String? get firstName => name?.split(' ').first;
}

/// 已轉成使用者看得懂的登入錯誤
class AuthException implements Exception {
  AuthException(this.message);
  final String message;
  @override
  String toString() => message;
}

abstract class Auth extends ChangeNotifier {
  Profile? get profile;

  /// 還在確認上次的登入狀態
  bool get checking;

  Future<void> signInWithGoogle();
  Future<void> signIn(String email, String password);
  Future<void> register(String name, String email, String password);
  Future<void> signOut();
  Future<void> updateName(String name);
  Future<void> updatePassword(String password);
  Future<String?> idToken();
}

class FirebaseAuthService extends Auth {
  FirebaseAuthService(this._auth, {this._desktop}) {
    _auth.userChanges().listen((user) {
      _checking = false;
      _profile = user == null ? null : _toProfile(user);
      notifyListeners();
    });
  }

  final FirebaseAuth _auth;
  final DesktopGoogle? _desktop; // Windows 才有，Google 登入改用瀏覽器授權
  Profile? _profile;
  bool _checking = true;

  @override
  Profile? get profile => _profile;
  @override
  bool get checking => _checking;

  static Profile _toProfile(User user) => Profile(
    uid: user.uid,
    name: user.displayName,
    email: user.email,
    photoUrl: user.photoURL,
    hasPassword: user.providerData.any((p) => p.providerId == 'password'),
    createdAt: user.metadata.creationTime,
  );

  static const _messages = {
    'user-not-found': '找不到此帳號',
    'wrong-password': '密碼錯誤',
    'invalid-email': '電子郵件格式不正確',
    'email-already-in-use': '此電子郵件已被使用',
    'weak-password': '密碼強度不足',
    'too-many-requests': '嘗試次數過多，請稍後再試',
    'requires-recent-login': '請重新登入後再執行此操作',
    'invalid-credential': '電子郵件或密碼錯誤',
    'operation-not-allowed': '此登入方式尚未啟用',
    'network-request-failed': '無法連線，請檢查網路後再試一次',
  };

  Future<void> _run(Future<void> Function() action) async {
    try {
      await action();
    } on FirebaseAuthException catch (error) {
      throw AuthException(_messages[error.code] ?? '發生錯誤（${error.code}）');
    }
  }

  @override
  Future<void> signInWithGoogle() => _run(() async {
    if (kIsWeb) {
      await _auth.signInWithPopup(GoogleAuthProvider());
      return;
    }
    if (_desktop case final desktop?) {
      final String? idToken;
      try {
        idToken = await desktop.signIn();
      } catch (error) {
        throw AuthException('$error'.replaceFirst('Exception: ', ''));
      }
      if (idToken == null) throw AuthException('Google 登入沒有完成，請再試一次。');
      await _auth.signInWithCredential(
        GoogleAuthProvider.credential(idToken: idToken),
      );
      return;
    }
    final GoogleSignInAccount account;
    try {
      account = await GoogleSignIn.instance.authenticate();
    } on GoogleSignInException catch (error) {
      debugPrint('[auth] Google 登入失敗：$error');
      throw AuthException(
        'Google 登入沒有完成。如果你沒有取消，可能是這個 App 還沒在 Firebase 登記好（${error.code.name}）。',
      );
    }
    await _auth.signInWithCredential(
      GoogleAuthProvider.credential(idToken: account.authentication.idToken),
    );
  });

  @override
  Future<void> signIn(String email, String password) => _run(
    () => _auth.signInWithEmailAndPassword(email: email, password: password),
  );

  @override
  Future<void> register(String name, String email, String password) =>
      _run(() async {
        final result = await _auth.createUserWithEmailAndPassword(
          email: email,
          password: password,
        );
        await result.user?.updateDisplayName(name);
      });

  @override
  Future<void> signOut() async {
    await _auth.signOut();
    // 下次 Google 登入時才會重新詢問要用哪個帳號
    if (!kIsWeb && _desktop == null) await GoogleSignIn.instance.signOut();
  }

  @override
  Future<void> updateName(String name) =>
      _run(() async => _auth.currentUser?.updateDisplayName(name));

  @override
  Future<void> updatePassword(String password) =>
      _run(() async => _auth.currentUser?.updatePassword(password));

  @override
  Future<String?> idToken() async => _auth.currentUser?.getIdToken();
}
