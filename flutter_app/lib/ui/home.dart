import 'package:flutter/services.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../data/todo_store.dart';
import '../services/sound.dart';
import 'chat_sheet.dart';
import 'pro_sheet.dart';
import 'settings_sheet.dart';
import 'theme.dart';
import 'toast_host.dart';
import 'todo_list.dart';
import 'widgets.dart';

const _viewIcons = {
  TodoView.inbox: Icons.inbox_outlined,
  TodoView.today: Icons.today_outlined,
  TodoView.week: Icons.view_week_outlined,
  TodoView.month: Icons.calendar_month_outlined,
  TodoView.other: Icons.radio_button_unchecked,
  TodoView.labels: Icons.sell_outlined,
};

String viewLabel(TodoView view) => t(bucketLabels[view.name] ?? '標籤');

class HomePage extends StatefulWidget {
  const HomePage({super.key});

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  final _list = GlobalKey<TodoListViewState>();
  bool _menuOpen = false;

  void _toggleMenu() {
    app.sound.play(Sfx.nav);
    setState(() => _menuOpen = !_menuOpen);
  }

  void _selectView(TodoView view) {
    app.sound.play(Sfx.nav);
    setState(() => _menuOpen = false);
    app.store.switchView(view);
  }

  void _openChat() {
    if (app.chat.recording) return;
    _list.currentState?.finishEdit();
    showChat(context);
  }

  void _undo() {
    if (!app.store.canUndo) return;
    app.sound.play(Sfx.undo);
    app.store.undo();
  }

  void _redo() {
    if (!app.store.canRedo) return;
    app.sound.play(Sfx.redo);
    app.store.redo();
  }

  /// 鍵盤快速鍵。輸入文字時，Ctrl+Z 由輸入框自己處理
  Map<ShortcutActivator, VoidCallback> get _shortcuts => {
    const SingleActivator(LogicalKeyboardKey.keyN, control: true): () =>
        _list.currentState?.addBlank(),
    const SingleActivator(LogicalKeyboardKey.keyZ, control: true): _undo,
    const SingleActivator(LogicalKeyboardKey.keyY, control: true): _redo,
    const SingleActivator(LogicalKeyboardKey.keyZ, control: true, shift: true):
        _redo,
    const SingleActivator(LogicalKeyboardKey.comma, control: true): () =>
        showSettings(context),
    const SingleActivator(LogicalKeyboardKey.escape): () =>
        _list.currentState?.finishEdit(),
    for (final (index, key) in const [
      LogicalKeyboardKey.digit1,
      LogicalKeyboardKey.digit2,
      LogicalKeyboardKey.digit3,
      LogicalKeyboardKey.digit4,
      LogicalKeyboardKey.digit5,
      LogicalKeyboardKey.digit6,
    ].indexed)
      SingleActivator(key, control: true): () =>
          _selectView(TodoView.values[index]),
  };

  @override
  Widget build(BuildContext context) => CallbackShortcuts(
    bindings: _shortcuts,
    // 用 FocusScope：輸入框失去焦點後，焦點仍留在這裡，快速鍵才繼續有效
    child: FocusScope(
      autofocus: true,
      child: isWide(context) ? _buildWide(context) : _buildNarrow(context),
    ),
  );

  Widget _buildWide(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _SideBar(
            onSelect: _selectView,
            onUndo: _undo,
            onRedo: _redo,
            onChat: _openChat,
          ),
          Expanded(
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 860),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 28),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const SizedBox(height: 14),
                      const _Header(),
                      const _AddForm(),
                      const SizedBox(height: 12),
                      Expanded(
                        child: TodoListView(key: _list, bottomPadding: 28),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    ),
  );

  Widget _buildNarrow(BuildContext context) {
    final p = context.pal;
    final keyboardOpen = MediaQuery.viewInsetsOf(context).bottom > 0;
    return PopScope(
      canPop: !_menuOpen,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) setState(() => _menuOpen = false);
      },
      child: Scaffold(
        body: SafeArea(
          bottom: false,
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 720),
              child: Stack(
                children: [
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const _Header(),
                      Expanded(child: TodoListView(key: _list)),
                    ],
                  ),
                  if (_menuOpen)
                    Positioned.fill(
                      child: GestureDetector(
                        behavior: HitTestBehavior.opaque,
                        onTap: () => setState(() => _menuOpen = false),
                      ),
                    ),
                  if (!keyboardOpen)
                    Positioned(
                      right: 16,
                      bottom: 14,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        spacing: 8,
                        children: [
                          if (_menuOpen) _ViewMenu(onSelect: _selectView),
                          _RoundButton(
                            tooltip: t('切換視圖'),
                            onTap: _toggleMenu,
                            child: Icon(
                              Icons.grid_view_outlined,
                              color: p.text,
                              size: 24,
                            ),
                          ),
                          _GlowingAvatar(onTap: _openChat),
                        ],
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
        bottomNavigationBar: keyboardOpen
            ? null
            : _BottomBar(
                onAdd: () => _list.currentState?.addBlank(),
                onUndo: _undo,
                onRedo: _redo,
              ),
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header();

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 18, 20, 14),
      child: Row(
        children: [
          Icon(Icons.check_rounded, color: p.accent, size: 36, weight: 800),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  t('星願清單'),
                  style: TextStyle(
                    fontSize: 24,
                    height: 1.2,
                    fontWeight: FontWeight.w700,
                    color: p.text,
                  ),
                ),
                const SizedBox(height: 4),
                ValueListenableBuilder(
                  valueListenable: app.today,
                  builder: (context, _, _) => Text(
                    DateFormat.yMMMMEEEEd(app.i18n.intlLocale)
                        .format(DateTime.now()),
                    style: TextStyle(fontSize: 14, color: p.muted),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// 大視窗上方的新增列
class _AddForm extends StatefulWidget {
  const _AddForm();

  @override
  State<_AddForm> createState() => _AddFormState();
}

class _AddFormState extends State<_AddForm> {
  final _controller = TextEditingController();
  final _focus = FocusNode();

  @override
  void dispose() {
    _controller.dispose();
    _focus.dispose();
    super.dispose();
  }

  void _submit() {
    final raw = _controller.text.trim();
    _focus.requestFocus(); // 可以接著輸入下一筆
    if (raw.isEmpty) return;
    app.sound.play(Sfx.add);
    final parsed = app.store.parseTitle(raw, const []);
    final id = app.store.add(
      parsed.text.isEmpty ? raw : parsed.text,
      categories: parsed.categories,
    );
    for (final tag in parsed.unknownTags) {
      askNewLabel(id, tag);
    }
    _controller.clear();
  }

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: 12),
    child: TextField(
      controller: _controller,
      focusNode: _focus,
      style: TextStyle(fontSize: 16, color: context.pal.text),
      onSubmitted: (_) => _submit(),
      decoration: InputDecoration(
        hintText: t('新增一個任務...'),
        contentPadding: const EdgeInsets.fromLTRB(18, 20, 18, 20),
        suffixIcon: Padding(
          padding: const EdgeInsets.all(8),
          child: FilledButton(onPressed: _submit, child: Text(t('新增'))),
        ),
      ),
    ),
  );
}

/// 大視窗左側欄
class _SideBar extends StatelessWidget {
  const _SideBar({
    required this.onSelect,
    required this.onUndo,
    required this.onRedo,
    required this.onChat,
  });

  final ValueChanged<TodoView> onSelect;
  final VoidCallback onUndo;
  final VoidCallback onRedo;
  final VoidCallback onChat;

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    Widget item(
      IconData icon,
      String label,
      VoidCallback? onTap, {
      String? shortcut,
      bool active = false,
      Color? color,
    }) {
      final tint = onTap == null
          ? p.muted.withValues(alpha: 0.4)
          : color ?? (active ? p.accent : p.muted);
      return Material(
        color: active ? p.accent.withValues(alpha: 0.1) : Colors.transparent,
        borderRadius: BorderRadius.circular(10),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
            child: Row(
              spacing: 12,
              children: [
                Icon(icon, size: 20, color: tint),
                Expanded(
                  child: Text(
                    label,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontSize: 15, color: tint),
                  ),
                ),
                if (shortcut != null)
                  Text(
                    shortcut,
                    style: TextStyle(
                      fontSize: 11,
                      color: p.muted.withValues(alpha: 0.6),
                    ),
                  ),
              ],
            ),
          ),
        ),
      );
    }

    return Container(
      width: 240,
      decoration: BoxDecoration(
        color: p.sidebar,
        border: Border(right: BorderSide(color: p.border)),
      ),
      padding: const EdgeInsets.all(16),
      child: ListenableBuilder(
        listenable: app.store,
        builder: (context, _) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: ListView(
                children: [
                  for (final view in TodoView.values)
                    item(
                      _viewIcons[view]!,
                      viewLabel(view),
                      () => onSelect(view),
                      shortcut: 'Ctrl+${view.index + 1}',
                      active: view == app.store.view,
                    ),
                  Divider(color: p.border, height: 25),
                  item(
                    Icons.undo_rounded,
                    t('上一步'),
                    app.store.canUndo ? onUndo : null,
                    shortcut: 'Ctrl+Z',
                  ),
                  item(
                    Icons.redo_rounded,
                    t('下一步'),
                    app.store.canRedo ? onRedo : null,
                    shortcut: 'Ctrl+Y',
                  ),
                  Divider(color: p.border, height: 25),
                  item(
                    Icons.settings_outlined,
                    t('設定'),
                    () => showSettings(context),
                    shortcut: 'Ctrl+,',
                  ),
                  item(
                    Icons.star_rounded,
                    t('升級 Pro'),
                    () => showPro(context),
                    color: p.accent,
                  ),
                ],
              ),
            ),
            Align(
              alignment: Alignment.centerLeft,
              child: _GlowingAvatar(onTap: onChat),
            ),
          ],
        ),
      ),
    );
  }
}

class _RoundButton extends StatelessWidget {
  const _RoundButton({
    required this.tooltip,
    required this.onTap,
    required this.child,
  });

  final String tooltip;
  final VoidCallback onTap;
  final Widget child;

  @override
  Widget build(BuildContext context) => Tooltip(
    message: tooltip,
    child: Material(
      color: context.pal.card,
      elevation: 6,
      shape: CircleBorder(side: BorderSide(color: context.pal.border)),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: SizedBox.square(dimension: 60, child: Center(child: child)),
      ),
    ),
  );
}

/// 角色頭像，外圈會緩慢發光
class _GlowingAvatar extends StatefulWidget {
  const _GlowingAvatar({required this.onTap});
  final VoidCallback onTap;

  @override
  State<_GlowingAvatar> createState() => _GlowingAvatarState();
}

class _GlowingAvatarState extends State<_GlowingAvatar>
    with SingleTickerProviderStateMixin {
  late final _controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1400),
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // 尊重系統的「移除動畫」設定
    if (MediaQuery.disableAnimationsOf(context)) {
      _controller.stop();
    } else if (!_controller.isAnimating) {
      _controller.repeat(reverse: true);
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Tooltip(
    message: t('開始語音對話'),
    child: GestureDetector(
      onTap: widget.onTap,
      child: AnimatedBuilder(
        animation: _controller,
        builder: (context, child) => DecoratedBox(
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            boxShadow: [
              BoxShadow(
                color: context.pal.accent.withValues(alpha: 0.2),
                spreadRadius: 7 * Curves.easeInOut.transform(_controller.value),
              ),
            ],
          ),
          child: child,
        ),
        child: CharacterAvatar(app.settings.character.image),
      ),
    ),
  );
}

class _ViewMenu extends StatelessWidget {
  const _ViewMenu({required this.onSelect});
  final ValueChanged<TodoView> onSelect;

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    return Material(
      color: p.card,
      elevation: 12,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(color: p.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: Padding(
        padding: const EdgeInsets.all(8),
        child: IntrinsicWidth(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (final view in TodoView.values)
                _menuItem(p, view, view == app.store.view),
            ],
          ),
        ),
      ),
    );
  }

  Widget _menuItem(Palette p, TodoView view, bool active) {
    final color = active ? p.accent : p.muted;
    return Material(
      color: active ? p.accent.withValues(alpha: 0.1) : Colors.transparent,
      borderRadius: BorderRadius.circular(10),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => onSelect(view),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
          child: Row(
            spacing: 10,
            children: [
              Icon(_viewIcons[view], size: 20, color: color),
              Text(
                viewLabel(view),
                style: TextStyle(fontSize: 15, color: color),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _BottomBar extends StatelessWidget {
  const _BottomBar({
    required this.onAdd,
    required this.onUndo,
    required this.onRedo,
  });
  final VoidCallback onAdd;
  final VoidCallback onUndo;
  final VoidCallback onRedo;

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    Widget button(
      String label,
      IconData icon,
      VoidCallback? onTap, {
      Color? color,
      double size = 27,
    }) => Expanded(
      child: IconButton(
        tooltip: label,
        onPressed: onTap,
        style: IconButton.styleFrom(minimumSize: const Size(0, 54)),
        color: color ?? p.muted,
        disabledColor: p.border.withValues(alpha: 0.45),
        icon: Icon(icon, size: size),
      ),
    );
    return DecoratedBox(
      decoration: BoxDecoration(
        color: p.nav,
        border: Border(top: BorderSide(color: p.border)),
      ),
      child: SafeArea(
        top: false,
        child: Center(
          heightFactor: 1,
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 560),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              child: ListenableBuilder(
                listenable: app.store,
                builder: (context, _) => Row(
                  children: [
                    button(
                      t('升級 Pro'),
                      Icons.star_rounded,
                      () => showPro(context),
                      color: p.accent,
                    ),
                    button(
                      t('設定'),
                      Icons.settings_outlined,
                      () => showSettings(context),
                    ),
                    button(
                      t('復原'),
                      Icons.undo_rounded,
                      app.store.canUndo ? onUndo : null,
                    ),
                    button(
                      t('重做'),
                      Icons.redo_rounded,
                      app.store.canRedo ? onRedo : null,
                    ),
                    button(
                      t('新增空白任務'),
                      Icons.add_rounded,
                      onAdd,
                      color: p.accent,
                      size: 36,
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
