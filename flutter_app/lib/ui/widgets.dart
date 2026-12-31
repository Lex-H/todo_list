import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../services/sound.dart';
import 'theme.dart';

/// 從畫面下方滑出的視窗，對應網頁版手機尺寸的對話框
Future<T?> showSheet<T>(BuildContext context, WidgetBuilder builder) async {
  app.sound.play(Sfx.open);
  final result = isWide(context)
      ? await _showDialog<T>(context, builder)
      : await _showBottomSheet<T>(context, builder);
  app.sound.play(Sfx.close);
  return result;
}

/// 電腦的大視窗：左側欄加右側清單，彈出內容顯示在正中間
bool isWide(BuildContext context) => MediaQuery.sizeOf(context).width >= 1024;

Future<T?> _showDialog<T>(BuildContext context, WidgetBuilder builder) =>
    showDialog<T>(
      context: context,
      barrierColor: context.pal.barrier,
      builder: (context) => Dialog(
        backgroundColor: context.pal.card,
        clipBehavior: Clip.antiAlias,
        constraints: const BoxConstraints(maxWidth: 560),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(20),
          side: BorderSide(color: context.pal.border),
        ),
        child: builder(context),
      ),
    );

Future<T?> _showBottomSheet<T>(BuildContext context, WidgetBuilder builder) =>
    showModalBottomSheet<T>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: context.pal.card,
      barrierColor: context.pal.barrier,
      constraints: const BoxConstraints(maxWidth: 560),
      shape: RoundedRectangleBorder(
        borderRadius: const BorderRadius.vertical(top: Radius.circular(20)),
        side: BorderSide(color: context.pal.border),
      ),
      builder: builder,
    );

/// 視窗的共同版面：標題列、可捲動的內容、固定在下面的按鈕
class SheetFrame extends StatelessWidget {
  const SheetFrame({
    super.key,
    required this.title,
    required this.children,
    this.actions = const [],
  });

  final Widget title;
  final List<Widget> children;
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.fromLTRB(
      18,
      14,
      18,
      16 + MediaQuery.viewInsetsOf(context).bottom,
    ),
    child: Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: DefaultTextStyle.merge(
                style: TextStyle(
                  fontSize: 20,
                  fontWeight: FontWeight.w700,
                  color: context.pal.text,
                ),
                child: title,
              ),
            ),
            IconButton(
              tooltip: t('關閉'),
              color: context.pal.muted,
              icon: const Icon(Icons.close),
              onPressed: () => Navigator.pop(context),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Flexible(
          child: SingleChildScrollView(
            keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: children,
            ),
          ),
        ),
        if (actions.isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(top: 14),
            child: Wrap(
              alignment: WrapAlignment.end,
              spacing: 10,
              runSpacing: 8,
              children: actions,
            ),
          ),
      ],
    ),
  );
}

class SecondaryButton extends StatelessWidget {
  const SecondaryButton(
    this.label, {
    super.key,
    required this.onPressed,
    this.color,
  });

  final String label;
  final VoidCallback? onPressed;
  final Color? color;

  @override
  Widget build(BuildContext context) => FilledButton(
    style: FilledButton.styleFrom(
      backgroundColor: context.pal.hover,
      foregroundColor: color ?? context.pal.text,
    ),
    onPressed: onPressed,
    child: Text(label),
  );
}

class FieldLabel extends StatelessWidget {
  const FieldLabel(this.text, {super.key, this.top = 20});
  final String text;
  final double top;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.only(top: top, bottom: 8),
    child: Text(text, style: TextStyle(fontSize: 14, color: context.pal.muted)),
  );
}

class Hint extends StatelessWidget {
  const Hint(this.text, {super.key, this.color});
  final String text;
  final Color? color;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 8),
    child: Text(
      text,
      style: TextStyle(
        fontSize: 14,
        height: 1.5,
        color: color ?? context.pal.muted,
      ),
    ),
  );
}

/// 圓角小按鈕：標籤、時間分類
class PillChip extends StatelessWidget {
  const PillChip(
    this.label, {
    super.key,
    required this.selected,
    required this.onTap,
    this.small = false,
    this.color,
  });

  final String label;
  final bool selected;
  final VoidCallback? onTap;
  final bool small;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    final accent = color ?? p.accent;
    return Semantics(
      button: onTap != null,
      selected: selected,
      child: Material(
        color: selected ? accent.withValues(alpha: 0.13) : Colors.transparent,
        shape: StadiumBorder(
          side: BorderSide(color: selected ? accent : p.border),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          canRequestFocus: false, // 編輯待辦時點標籤，鍵盤不收起來
          child: Padding(
            padding: small
                ? const EdgeInsets.symmetric(horizontal: 11, vertical: 5)
                : const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
            child: Text(
              label,
              style: TextStyle(
                fontSize: small ? 12.5 : 14,
                color: selected ? accent : p.muted,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class CharacterAvatar extends StatelessWidget {
  const CharacterAvatar(
    this.image, {
    super.key,
    this.size = 60,
    this.border = 2,
    this.color,
  });

  final String image;
  final double size;
  final double border;
  final Color? color;

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    padding: EdgeInsets.all(border),
    decoration: BoxDecoration(
      shape: BoxShape.circle,
      color: color ?? context.pal.accent,
    ),
    child: ClipOval(
      child: Image.asset(image, fit: BoxFit.cover, excludeFromSemantics: true),
    ),
  );
}

/// 跳出確認視窗；[again] 有給時要再確認第二次
Future<bool> confirm(
  BuildContext context,
  String message, {
  String? again,
}) async {
  for (final text in [message, ?again]) {
    if (!context.mounted) return false;
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        content: Text(text, style: TextStyle(color: context.pal.text)),
        actions: [
          SecondaryButton(
            t('取消'),
            onPressed: () => Navigator.pop(context, false),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: Text(t('確定')),
          ),
        ],
      ),
    );
    if (ok != true) return false;
  }
  return true;
}
