import 'dart:async';

import 'package:flutter/foundation.dart';

import '../core/util.dart';

enum ToastKind { plain, undo, confirm }

class ToastItem {
  ToastItem(
    this.kind,
    this.message, {
    this.actionLabel,
    this.skipLabel,
    this.onAction,
    this.onSkip,
  });

  final String id = newId();
  final ToastKind kind;
  final String message;
  final String? actionLabel;
  final String? skipLabel;
  final VoidCallback? onAction;
  final VoidCallback? onSkip;
}

/// 畫面下方的提示。一般提示同時只有一個；需要回答的（確認）排在上面，一次問一個。
class Toasts extends ChangeNotifier {
  ToastItem? message;
  final List<ToastItem> _confirms = [];
  Timer? _messageTimer;
  Timer? _confirmTimer;

  ToastItem? get confirm => _confirms.firstOrNull;

  void show(ToastItem item, [Duration duration = const Duration(seconds: 3)]) {
    _messageTimer?.cancel();
    message = item;
    _messageTimer = Timer(duration, () => dismiss(item));
    notifyListeners();
  }

  void ask(ToastItem item, {bool autoSkip = true}) {
    _confirms.add(item);
    if (_confirms.length == 1) _startConfirm(autoSkip);
    notifyListeners();
  }

  void _startConfirm(bool autoSkip) {
    _confirmTimer?.cancel();
    if (!autoSkip) return;
    final item = _confirms.first;
    _confirmTimer = Timer(const Duration(seconds: 5), () {
      item.onSkip?.call();
      dismiss(item);
    });
  }

  void dismiss(ToastItem item) {
    if (message == item) message = null;
    final wasFirst = confirm == item;
    _confirms.remove(item);
    if (wasFirst) {
      _confirmTimer?.cancel();
      if (_confirms.isNotEmpty) _startConfirm(true);
    }
    notifyListeners();
  }

  void clear() {
    _messageTimer?.cancel();
    _confirmTimer?.cancel();
    message = null;
    _confirms.clear();
    notifyListeners();
  }
}
