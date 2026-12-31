import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../services/auth.dart';
import 'theme.dart';
import 'widgets.dart';

Future<void> showProfile(BuildContext context) =>
    showSheet<void>(context, (_) => const _ProfileSheet());

class ProfilePhoto extends StatelessWidget {
  const ProfilePhoto(this.url, {super.key, required this.size});
  final String? url;
  final double size;

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    final fallback = Icon(
      Icons.person_outline,
      color: p.muted,
      size: size * 0.6,
    );
    return Container(
      width: size,
      height: size,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: p.hover,
        border: Border.all(color: p.border),
      ),
      child: url == null
          ? fallback
          : Image.network(
              url!,
              fit: BoxFit.cover,
              errorBuilder: (_, _, _) => fallback,
            ),
    );
  }
}

class _ProfileSheet extends StatefulWidget {
  const _ProfileSheet();

  @override
  State<_ProfileSheet> createState() => _ProfileSheetState();
}

class _ProfileSheetState extends State<_ProfileSheet> {
  final _name = TextEditingController(text: app.auth.profile?.name);
  final _password = TextEditingController();
  String _status = '';
  bool _failed = false;
  bool _busy = false;

  @override
  void dispose() {
    _name.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _run(
    String? problem,
    Future<void> Function() action,
    String done,
  ) async {
    var message = problem;
    if (message == null) {
      setState(() => _busy = true);
      try {
        await action();
      } on AuthException catch (error) {
        message = error.message;
      }
    }
    if (!mounted) return;
    setState(() {
      _busy = false;
      _failed = message != null;
      _status = message ?? done;
    });
  }

  void _saveName() {
    final name = _name.text.trim();
    _run(
      name.isEmpty ? '請輸入暱稱' : null,
      () => app.auth.updateName(name),
      '暱稱已更新 ✓',
    );
  }

  Future<void> _savePassword() async {
    final password = _password.text;
    await _run(
      password.length < 6 ? '密碼至少需要 6 位' : null,
      () => app.auth.updatePassword(password),
      '密碼已更新 ✓',
    );
    if (mounted && !_failed) _password.clear();
  }

  Future<void> _signOut() async {
    if (!await confirm(context, t('確定要登出嗎？你的待辦會先收起來，重新登入後會再出現。'))) return;
    if (!mounted) return;
    setState(() => _busy = true);
    // 登出後根畫面會換成登入頁，並關掉所有視窗
    await app.signOut();
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: app.auth,
    builder: (context, _) {
      final p = context.pal;
      final profile = app.auth.profile;
      if (profile == null) return const SizedBox.shrink();
      final created = profile.createdAt;
      return SheetFrame(
        title: Text(t('會員資料')),
        children: [
          Row(
            spacing: 16,
            children: [
              ProfilePhoto(profile.photoUrl, size: 56),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  spacing: 3,
                  children: [
                    Text(
                      (profile.name ?? '').isEmpty ? '（未設定暱稱）' : profile.name!,
                      style: TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w700,
                        color: p.text,
                      ),
                    ),
                    Text(
                      profile.email ?? '',
                      style: TextStyle(fontSize: 13, color: p.muted),
                    ),
                    if (created != null)
                      Text(
                        '加入於 ${DateFormat.yMd(app.i18n.intlLocale).format(created.toLocal())}',
                        style: TextStyle(fontSize: 12, color: p.muted),
                      ),
                  ],
                ),
              ),
            ],
          ),
          FieldLabel(t('修改暱稱')),
          _field(_name, '輸入新暱稱', '儲存', _saveName),
          if (profile.hasPassword) ...[
            FieldLabel(t('修改密碼')),
            _field(_password, '新密碼（至少 6 位）', '修改', _savePassword, secret: true),
          ],
          if (_status.isNotEmpty)
            Hint(_status, color: _failed ? Palette.danger : null),
          const SizedBox(height: 20),
          Align(
            alignment: Alignment.centerLeft,
            child: SecondaryButton(
              t('登出'),
              color: Palette.danger,
              onPressed: _busy ? null : _signOut,
            ),
          ),
        ],
      );
    },
  );

  Widget _field(
    TextEditingController controller,
    String hint,
    String button,
    VoidCallback onSave, {
    bool secret = false,
  }) => Row(
    spacing: 8,
    children: [
      Expanded(
        child: TextField(
          controller: controller,
          obscureText: secret,
          style: TextStyle(color: context.pal.text),
          decoration: InputDecoration(hintText: t(hint)),
          onSubmitted: (_) => onSave(),
        ),
      ),
      SecondaryButton(t(button), onPressed: _busy ? null : onSave),
    ],
  );
}
