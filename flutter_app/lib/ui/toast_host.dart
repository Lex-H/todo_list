import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../app_state.dart';
import '../services/toasts.dart';
import 'theme.dart';

final adLink = Uri.parse('https://uplcm.com/4/12475246');

Future<void> openAdLink() =>
    launchUrl(adLink, mode: LaunchMode.externalApplication);

void showUndoToast(String message) => app.toasts.show(
  ToastItem(
    ToastKind.undo,
    message,
    actionLabel: t('撤銷'),
    onAction: app.store.undo,
  ),
);

/// 標題裡出現清單沒有的 #標籤 時，問使用者要不要新增
void askNewLabel(String todoId, String tag) => app.toasts.ask(
  ToastItem(
    ToastKind.confirm,
    t('發現新標籤 {tag}，要加入清單嗎？', {'tag': '#$tag'}),
    actionLabel: t('新增'),
    skipLabel: t('略過'),
    onAction: () {
      app.store.addLabel(tag);
      final todo = app.store.find(todoId);
      if (todo != null && !(todo['categories'] as List).contains(tag)) {
        app.store.update(todoId, {
          'categories': [...todo['categories'] as List, tag],
        });
      }
    },
  ),
);

void maybeShowAd() {
  if (app.settings.shouldShowAd()) showAd();
}

void showAd() => app.toasts.show(
  ToastItem(
    ToastKind.plain,
    t('🌟 喜歡星願清單？點此廣告支持開發者'),
    actionLabel: t('前往'),
    onAction: openAdLink,
  ),
  const Duration(seconds: 10),
);

/// 疊在所有畫面最上層的提示
class ToastHost extends StatelessWidget {
  const ToastHost({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => Stack(
    children: [
      child,
      Positioned(
        left: 16,
        right: 16,
        bottom:
            84 +
            MediaQuery.viewPaddingOf(context).bottom +
            MediaQuery.viewInsetsOf(context).bottom,
        child: ListenableBuilder(
          listenable: app.toasts,
          builder: (context, _) => Column(
            spacing: 10,
            children: [
              if (app.toasts.confirm case final item?)
                _ToastCard(item, key: ValueKey(item.id)),
              if (app.toasts.message case final item?)
                _ToastCard(item, key: ValueKey(item.id)),
            ],
          ),
        ),
      ),
    ],
  );
}

class _ToastCard extends StatelessWidget {
  const _ToastCard(this.item, {super.key});
  final ToastItem item;

  void _finish(VoidCallback? action) {
    app.toasts.dismiss(item);
    action?.call();
  }

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    final confirm = item.kind == ToastKind.confirm;
    return TweenAnimationBuilder(
      tween: Tween(begin: 0.0, end: 1.0),
      duration: const Duration(milliseconds: 220),
      builder: (context, value, child) => Opacity(
        opacity: value,
        child: Transform.translate(
          offset: Offset(0, 12 * (1 - value)),
          child: child,
        ),
      ),
      child: Dismissible(
        key: ValueKey(item.id),
        onDismissed: (_) => _finish(item.onSkip),
        child: Semantics(
          liveRegion: true,
          child: Material(
            color: p.card,
            elevation: 10,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
              side: BorderSide(color: confirm ? p.accent : p.border),
            ),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 8, 8),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  spacing: 6,
                  children: [
                    Flexible(
                      child: Padding(
                        padding: const EdgeInsets.symmetric(vertical: 6),
                        child: Text(
                          item.message,
                          style: TextStyle(fontSize: 14, color: p.text),
                        ),
                      ),
                    ),
                    if (item.actionLabel case final label?)
                      confirm
                          ? FilledButton(
                              onPressed: () => _finish(item.onAction),
                              child: Text(label),
                            )
                          : TextButton(
                              style: TextButton.styleFrom(
                                foregroundColor: p.accent,
                              ),
                              onPressed: () => _finish(item.onAction),
                              child: Text(label),
                            ),
                    if (item.skipLabel case final label?)
                      TextButton(
                        style: TextButton.styleFrom(foregroundColor: p.muted),
                        onPressed: () => _finish(item.onSkip),
                        child: Text(label),
                      ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
