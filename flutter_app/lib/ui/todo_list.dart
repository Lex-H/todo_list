import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/services.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../data/schema.dart';
import '../data/todo_store.dart';
import '../services/reminders.dart';
import '../services/sound.dart';
import 'edit_sheet.dart';
import 'reminder_sheet.dart';
import 'theme.dart';
import 'toast_host.dart';
import 'view_sheet.dart';
import 'widgets.dart';

const _emptyMessages = {
  TodoView.inbox: 'Inbox 目前是空的，把想法放進來吧。',
  TodoView.today: '今天沒有任何待辦事項。',
  TodoView.week: '本周沒有任何待辦事項。',
  TodoView.month: '本月沒有任何待辦事項。',
  TodoView.other: '目前沒有其他待辦事項。',
};

/// 正在拖曳的待辦
class _Drag {
  _Drag({
    required this.todo,
    required this.block,
    required this.order,
    required this.start,
    required this.rect,
  }) : initialOrder = order,
       top = rect.top;

  final Todo todo;
  final Set<String> block; // 自己和跟著一起移動的子項目
  final List<String> initialOrder;
  final Offset start;
  final Rect rect; // 開始拖曳時的位置
  List<String> order; // 目前畫面上的順序
  double top;
  double dx = 0;
  Axis? axis;
}

class TodoListView extends StatefulWidget {
  const TodoListView({super.key, this.bottomPadding = 160});

  /// 留白讓最後一筆不會被右下角的按鈕擋住
  final double bottomPadding;

  @override
  State<TodoListView> createState() => TodoListViewState();
}

class TodoListViewState extends State<TodoListView> {
  final _stackKey = GlobalKey();
  final _editorKey = GlobalKey(); // 換到下一筆時沿用同一個輸入框，鍵盤才不會收起來
  final _rowKeys = <String, GlobalKey>{};
  final _controller = TextEditingController();
  final _focus = FocusNode();
  final _scroll = ScrollController();
  String? _editingId;
  String? _burstId; // 剛勾選的待辦，播放動畫用
  final _removing = <String>{};
  _Drag? _drag;

  TodoStore get _store => app.store;

  @override
  void dispose() {
    _controller.dispose();
    _focus.dispose();
    _scroll.dispose();
    super.dispose();
  }

  // === 編輯標題 ===

  void _beginEdit(Todo todo) {
    if (_editingId == todo.id) return;
    finishEdit();
    setState(() {
      _editingId = todo.id;
      _controller.text = todo.summary;
      _controller.selection = TextSelection.collapsed(
        offset: todo.summary.length,
      );
    });
    // 等輸入框出現後再要焦點；換到下一筆時鍵盤不會收起來
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _focus.requestFocus();
    });
  }

  void finishEdit() {
    final id = _editingId;
    if (id == null) return;
    setState(() => _editingId = null);
    final todo = _store.find(id);
    final raw = _controller.text.trim();
    if (todo == null || raw.isEmpty) return;
    final parsed = _store.parseTitle(raw, todo.categories);
    // 只輸入標籤時保留原本的標題
    final summary = parsed.text.isEmpty ? todo.summary : parsed.text;
    if (summary != todo.summary ||
        parsed.categories.length != todo.categories.length) {
      _store.update(id, {'summary': summary, 'categories': parsed.categories});
    }
    for (final tag in parsed.unknownTags) {
      askNewLabel(id, tag);
    }
  }

  void _submitEdit() {
    final id = _editingId!;
    final empty = _controller.text.trim().isEmpty;
    finishEdit();
    if (empty) {
      _focus.unfocus();
      return;
    }
    final next = _store.addBlankAfter(id);
    if (next != null) _beginEdit(_store.find(next)!);
  }

  void addBlank() {
    finishEdit();
    app.sound.play(Sfx.add);
    final id = _store.add('');
    if (_scroll.hasClients) _scroll.jumpTo(0);
    _beginEdit(_store.find(id)!);
  }

  void _toggleLabel(Todo todo, String label) {
    final added = !todo.categories.contains(label);
    _store.update(todo.id, {
      'categories': [
        for (final item in todo.categories)
          if (item != label) item,
        if (added) label,
      ],
    });
    showUndoToast(t(added ? '任務已加入「{l}」' : '任務已從「{l}」移除', {'l': t(label)}));
  }

  Future<void> _openSheet(
    String id,
    Future<void> Function(BuildContext, String) open,
  ) async {
    finishEdit();
    _focus.unfocus();
    await open(context, id);
  }

  // === 勾選與刪除 ===

  void _toggle(Todo todo) {
    app.sound.play(todo.completed ? Sfx.uncheck : Sfx.complete);
    HapticFeedback.lightImpact();
    setState(() => _burstId = todo.id);
    _store.toggle(todo.id);
    if (!todo.completed) maybeShowAd();
  }

  Future<void> _delete(Todo todo) async {
    app.sound.play(Sfx.delete);
    setState(() => _removing.add(todo.id));
    await Future<void>.delayed(const Duration(milliseconds: 160));
    if (!mounted) return;
    _removing.remove(todo.id);
    _store.delete(todo.id);
  }

  // === 拖曳：上下排序，左右改變階層 ===

  Rect? _rowRect(String id) {
    final box = _rowKeys[id]?.currentContext?.findRenderObject();
    if (box is! RenderBox || !box.attached || !box.hasSize) return null;
    return box.localToGlobal(Offset.zero) & box.size;
  }

  void _startDrag(Todo todo, Offset position) {
    finishEdit();
    _focus.unfocus();
    final rect = _rowRect(todo.id);
    if (rect == null) return;
    HapticFeedback.mediumImpact();
    final visible = _store.visible;
    setState(() {
      _drag = _Drag(
        todo: todo,
        block: {
          todo.id,
          for (final item in visible)
            if (item.parentId == todo.id) item.id,
        },
        order: [for (final item in visible) item.id],
        start: position,
        rect: rect,
      );
    });
  }

  void _moveDrag(Offset position) {
    final drag = _drag;
    if (drag == null) return;
    final delta = position - drag.start;
    if (drag.axis == null) {
      if (delta.distance < 8) return;
      drag.axis = delta.dx.abs() > delta.dy.abs()
          ? Axis.horizontal
          : Axis.vertical;
    }
    setState(() {
      if (drag.axis == Axis.horizontal) {
        final canIndent = drag.todo.parentId == null && drag.block.length == 1;
        drag.dx = delta.dx.clamp(
          drag.todo.parentId != null ? -40.0 : 0.0,
          canIndent ? 40.0 : 0.0,
        );
        return;
      }
      final viewport = _viewport;
      drag.top = (drag.rect.top + delta.dy).clamp(
        viewport.top,
        (viewport.bottom - drag.rect.height).clamp(
          viewport.top,
          double.infinity,
        ),
      );
      _reorder(drag, position.dy.clamp(viewport.top + 1, viewport.bottom - 1));
    });
  }

  Rect get _viewport {
    final box = _stackKey.currentContext!.findRenderObject()! as RenderBox;
    return box.localToGlobal(Offset.zero) & box.size;
  }

  void _reorder(_Drag drag, double y) {
    for (final id in drag.order) {
      if (drag.block.contains(id)) continue;
      final rect = _rowRect(id);
      if (rect == null || y < rect.top || y > rect.bottom) continue;
      final target = _store.find(id);
      if (target == null || target.completed != drag.todo.completed) return;
      final after = y > rect.center.dy;
      final Set<String> targetBlock;
      if (drag.todo.parentId != null) {
        // 子項目只能在同一個上層裡面移動
        if (target.parentId != drag.todo.parentId) return;
        targetBlock = {id};
      } else {
        final root = target.parentId ?? id;
        targetBlock = {
          for (final other in drag.order)
            if (other == root || _store.find(other)?.parentId == root) other,
        };
      }
      final moving = drag.order.where(drag.block.contains).toList();
      final rest = [
        for (final other in drag.order)
          if (!drag.block.contains(other)) other,
      ];
      final index = after
          ? rest.lastIndexWhere(targetBlock.contains) + 1
          : rest.indexWhere(targetBlock.contains);
      drag.order = rest..insertAll(index, moving);
      return;
    }
  }

  void _endDrag() {
    final drag = _drag;
    if (drag == null) return;
    setState(() => _drag = null);
    final todo = _store.find(drag.todo.id);
    if (todo == null) return; // 拖曳途中被另一台裝置刪掉
    final order = [
      for (final id in drag.order)
        if (_store.find(id) != null) id,
    ];
    if (drag.axis == Axis.horizontal && drag.dx > 20) {
      final index = order.indexOf(todo.id);
      final previous = index > 0 ? _store.find(order[index - 1]) : null;
      final parent = _store.find(previous?.parentId ?? previous?.id ?? '');
      if (parent != null &&
          parent.parentId == null &&
          parent.completed == todo.completed) {
        _store.applyDrag(
          order,
          movedId: todo.id,
          changeParent: true,
          newParentId: parent.id,
        );
      }
    } else if (drag.axis == Axis.horizontal && drag.dx < -20) {
      _store.applyDrag(order, movedId: todo.id, changeParent: true);
    } else if (!listEquals(drag.order, drag.initialOrder)) {
      _store.applyDrag(order);
    }
  }

  // === 畫面 ===

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Listenable.merge([_store, app.settings]),
    builder: (context, _) {
      final p = context.pal;
      var items = _store.visible;
      final drag = _drag;
      if (drag != null) {
        final byId = {for (final item in items) item.id: item};
        items = [for (final id in drag.order) ?byId[id]];
      }
      _rowKeys.removeWhere((id, _) => _store.find(id) == null);
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (_store.view == TodoView.labels) _LabelBar(store: _store),
          Expanded(
            child: Stack(
              key: _stackKey,
              children: [
                if (items.isEmpty)
                  Align(
                    alignment: Alignment.topCenter,
                    child: Padding(
                      padding: const EdgeInsets.all(36),
                      child: Text(
                        _store.view == TodoView.labels
                            ? t('「{label}」目前沒有任何待辦事項。', {
                                'label': t(_store.activeLabel),
                              })
                            : t(_emptyMessages[_store.view]!),
                        textAlign: TextAlign.center,
                        style: TextStyle(color: p.muted, fontSize: 16),
                      ),
                    ),
                  ),
                ListView.builder(
                  controller: _scroll,
                  padding: EdgeInsets.fromLTRB(12, 6, 12, widget.bottomPadding),
                  itemCount: items.length,
                  itemBuilder: (context, index) =>
                      _buildItem(items[index], drag),
                ),
                if (drag != null) _floatingRow(drag),
              ],
            ),
          ),
        ],
      );
    },
  );

  Widget _buildItem(Todo todo, _Drag? drag) {
    final key = _rowKeys.putIfAbsent(todo.id, GlobalKey.new);
    final dragged = drag != null && drag.block.contains(todo.id);
    if (dragged && todo.id != drag.todo.id) {
      return SizedBox.shrink(key: ValueKey(todo.id)); // 子項目收到上層底下
    }
    final editing = _editingId == todo.id;
    final row = AnimatedOpacity(
      opacity: _removing.contains(todo.id) ? 0 : (dragged ? 0.25 : 1),
      duration: const Duration(milliseconds: 150),
      child: AnimatedScale(
        scale: _removing.contains(todo.id) ? 0.96 : 1,
        duration: const Duration(milliseconds: 150),
        child: _TodoRow(
          key: key,
          todo: todo,
          burst: _burstId == todo.id,
          editor: editing ? _editField(todo) : null,
          onToggle: () => _toggle(todo),
          onDelete: () => _delete(todo),
          onTap: () => _beginEdit(todo),
          onDragStart: (position) => _startDrag(todo, position),
          onDragMove: _moveDrag,
          onDragEnd: _endDrag,
        ),
      ),
    );
    return Padding(
      key: ValueKey(todo.id),
      padding: EdgeInsets.only(
        left: todo.parentId != null ? 28 : 0,
        bottom: 10,
      ),
      child: editing
          ? TapRegion(
              onTapOutside: (_) {
                finishEdit();
                _focus.unfocus();
              },
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [row, _editHint(todo)],
              ),
            )
          : row,
    );
  }

  Widget _floatingRow(_Drag drag) {
    final origin = _viewport.topLeft;
    return Positioned(
      left: drag.rect.left - origin.dx + drag.dx,
      top: drag.top - origin.dy,
      width: drag.rect.width,
      child: IgnorePointer(child: _TodoRow(todo: drag.todo, lifted: true)),
    );
  }

  Widget _editField(Todo todo) => TextField(
    key: _editorKey,
    controller: _controller,
    focusNode: _focus,
    maxLines: null,
    keyboardType: TextInputType.text,
    textInputAction: TextInputAction.next,
    style: TextStyle(fontSize: 16, color: context.pal.text),
    decoration: InputDecoration(
      contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(8),
        borderSide: BorderSide(color: context.pal.accent),
      ),
    ),
    onTapOutside: (_) {}, // 由外層的 TapRegion 處理
    onEditingComplete: () {}, // 不要收鍵盤，接著編輯下一筆
    onSubmitted: (_) => _submitEdit(),
  );

  Widget _editHint(Todo todo) {
    final p = context.pal;
    Widget action(
      String label,
      Future<void> Function(BuildContext, String) open,
    ) => TextButton(
      style: TextButton.styleFrom(
        foregroundColor: p.muted,
        textStyle: const TextStyle(fontSize: 13),
      ),
      onPressed: () => _openSheet(todo.id, open),
      child: Text(label),
    );
    return DecoratedBox(
      decoration: BoxDecoration(
        color: p.sidebar,
        borderRadius: const BorderRadius.vertical(bottom: Radius.circular(10)),
        border: Border.all(color: p.border),
      ),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 8, 12, 2),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _Suggestions(controller: _controller, exceptId: todo.id),
            if (todo.description.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Text(
                  todo.description,
                  maxLines: 6,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 13, color: p.muted),
                ),
              ),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final label in _store.labels)
                  PillChip(
                    t(label),
                    small: true,
                    selected: todo.categories.contains(label),
                    onTap: () => _toggleLabel(todo, label),
                  ),
              ],
            ),
            Wrap(
              children: [
                action(t('設定提醒'), showReminderSheet),
                action(t('查看詳情'), showTodoDetails),
                action(t('完整編輯 ···'), showTodoEditor),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// 輸入時建議相同開頭的標籤和用過的標題
class _Suggestions extends StatelessWidget {
  const _Suggestions({required this.controller, required this.exceptId});
  final TextEditingController controller;
  final String exceptId;

  static List<({String text, bool isLabel})> find(
    String input,
    TodoStore store,
    String exceptId,
  ) {
    final query = input.trim().toLowerCase();
    if (query.isEmpty) return const [];
    final hash = input.lastIndexOf('#');
    final tag = hash < 0 ? null : input.substring(hash + 1).toLowerCase();
    final labels = [
      if (tag != null)
        for (final label in store.labels)
          if (label.toLowerCase().contains(tag) && label.toLowerCase() != tag)
            (text: '${input.substring(0, hash)}#$label', isLabel: true),
    ].take(3).toList();
    final titles = {
      for (final item in store.todos)
        if (item.id != exceptId &&
            item.summary.toLowerCase().contains(query) &&
            item.summary.toLowerCase() != query)
          item.summary,
    }.take(5 - labels.length);
    return [
      ...labels,
      for (final title in titles) (text: title, isLabel: false),
    ];
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: controller,
    builder: (context, _) {
      final todo = app.store.find(exceptId);
      // 還沒改過標題時不顯示，避免一點開就跳出一排建議
      if (todo == null || controller.text == todo.summary) {
        return const SizedBox.shrink();
      }
      final p = context.pal;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final item in find(controller.text, app.store, exceptId))
            InkWell(
              canRequestFocus: false,
              onTap: () => controller.value = TextEditingValue(
                text: item.text,
                selection: TextSelection.collapsed(offset: item.text.length),
              ),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 9),
                child: Text(
                  item.text,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 14,
                    color: item.isLabel ? p.accent : p.text,
                  ),
                ),
              ),
            ),
        ],
      );
    },
  );
}

class _LabelBar extends StatelessWidget {
  const _LabelBar({required this.store});
  final TodoStore store;

  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.symmetric(horizontal: 12),
    padding: const EdgeInsets.only(bottom: 12),
    decoration: BoxDecoration(
      border: Border(bottom: BorderSide(color: context.pal.border)),
    ),
    child: Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        for (final label in store.labels)
          PillChip(
            t(label),
            selected: label == store.activeLabel,
            color: context.pal.tag,
            onTap: () => store.switchLabel(label),
          ),
      ],
    ),
  );
}

class _TodoRow extends StatelessWidget {
  const _TodoRow({
    super.key,
    required this.todo,
    this.editor,
    this.burst = false,
    this.lifted = false,
    this.onToggle,
    this.onDelete,
    this.onTap,
    this.onDragStart,
    this.onDragMove,
    this.onDragEnd,
  });

  final Todo todo;
  final Widget? editor;
  final bool burst;
  final bool lifted; // 正被拿起來拖曳
  final VoidCallback? onToggle;
  final VoidCallback? onDelete;
  final VoidCallback? onTap;
  final ValueChanged<Offset>? onDragStart;
  final ValueChanged<Offset>? onDragMove;
  final VoidCallback? onDragEnd;

  Reminder? get _nextReminder =>
      remindersOf([todo], DateTime.now()).firstOrNull;

  String? get _time {
    final start = todo['dtstart'];
    return todo['gcalEventId'] != null &&
            start is String &&
            start.length >= 16 &&
            todo['allDay'] != true
        ? start.substring(11, 16)
        : null;
  }

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    final time = _time;
    return Opacity(
      opacity: todo.completed && !lifted ? 0.72 : 1,
      child: Material(
        color: lifted ? p.hover : p.card,
        elevation: lifted ? 10 : 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: BorderSide(color: lifted ? p.accent : p.border),
        ),
        clipBehavior: Clip.antiAlias,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 62),
          child: Row(
            children: [
              _DragHandle(
                label: t(
                  todo.parentId == null
                      ? '長按拖曳「{s}」調整順序，向右拖曳可縮排為子項目'
                      : '長按拖曳「{s}」調整順序，向左拖曳可取消縮排',
                  {'s': todo.summary},
                ),
                color: lifted ? p.accent : p.muted,
                onStart: onDragStart,
                onMove: onDragMove,
                onEnd: onDragEnd,
              ),
              _CheckBox(
                checked: todo.completed,
                burst: burst,
                label: t(todo.completed ? '標記「{s}」為未完成' : '完成「{s}」', {
                  's': todo.summary,
                }),
                onTap: onToggle,
              ),
              if (time != null)
                Padding(
                  padding: const EdgeInsets.only(left: 4),
                  child: Text(
                    time,
                    style: TextStyle(fontSize: 13, color: p.accent),
                  ),
                ),
              Expanded(
                child:
                    editor ??
                    InkWell(
                      onTap: onTap,
                      child: Container(
                        constraints: const BoxConstraints(minHeight: 62),
                        alignment: Alignment.centerLeft,
                        padding: const EdgeInsets.fromLTRB(8, 10, 4, 10),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              todo.summary,
                              style: TextStyle(
                                fontSize: 16,
                                height: 1.45,
                                color: todo.completed ? p.muted : p.text,
                                decoration: todo.completed
                                    ? TextDecoration.lineThrough
                                    : null,
                                decorationColor: p.muted,
                              ),
                            ),
                            if (_nextReminder case final next?)
                              Row(
                                spacing: 4,
                                children: [
                                  Icon(
                                    next.isAlarm
                                        ? Icons.alarm
                                        : Icons.notifications_none,
                                    size: 14,
                                    color: p.accent,
                                  ),
                                  Flexible(
                                    child: Text(
                                      DateFormat.MMMd(app.i18n.intlLocale)
                                          .add_Hm()
                                          .format(next.at),
                                      style: TextStyle(
                                        fontSize: 12,
                                        color: p.muted,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                          ],
                        ),
                      ),
                    ),
              ),
              IconButton(
                tooltip: t('刪除「{s}」', {'s': todo.summary}),
                onPressed: onDelete,
                color: p.muted,
                icon: const Icon(Icons.close, size: 20),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _DragHandle extends StatelessWidget {
  const _DragHandle({
    required this.label,
    required this.color,
    this.onStart,
    this.onMove,
    this.onEnd,
  });

  final String label;
  final Color color;
  final ValueChanged<Offset>? onStart;
  final ValueChanged<Offset>? onMove;
  final VoidCallback? onEnd;

  @override
  Widget build(BuildContext context) => Semantics(
    label: label,
    child: RawGestureDetector(
      behavior: HitTestBehavior.opaque,
      gestures: {
        LongPressGestureRecognizer:
            GestureRecognizerFactoryWithHandlers<LongPressGestureRecognizer>(
              () => LongPressGestureRecognizer(
                duration: const Duration(milliseconds: 350),
                supportedDevices: {...PointerDeviceKind.values}
                  ..remove(PointerDeviceKind.mouse),
              ),
              (recognizer) => recognizer
                ..onLongPressStart = ((details) =>
                    onStart?.call(details.globalPosition))
                ..onLongPressMoveUpdate = ((details) =>
                    onMove?.call(details.globalPosition))
                ..onLongPressEnd = ((_) => onEnd?.call())
                ..onLongPressCancel = onEnd,
            ),
        // 滑鼠不必長按，按住就能拖
        PanGestureRecognizer:
            GestureRecognizerFactoryWithHandlers<PanGestureRecognizer>(
              () => PanGestureRecognizer(
                supportedDevices: {PointerDeviceKind.mouse},
              )..dragStartBehavior = DragStartBehavior.down,
              (recognizer) => recognizer
                ..onStart = ((details) => onStart?.call(details.globalPosition))
                ..onUpdate = ((details) => onMove?.call(details.globalPosition))
                ..onEnd = ((_) => onEnd?.call())
                ..onCancel = onEnd,
            ),
      },
      child: MouseRegion(
        cursor: SystemMouseCursors.grab,
        child: SizedBox(
          width: 40,
          height: 62,
          child: Icon(Icons.drag_indicator, color: color, size: 22),
        ),
      ),
    ),
  );
}

class _CheckBox extends StatelessWidget {
  const _CheckBox({
    required this.checked,
    required this.burst,
    required this.label,
    required this.onTap,
  });

  final bool checked;
  final bool burst;
  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    final box = AnimatedContainer(
      duration: const Duration(milliseconds: 150),
      width: 26,
      height: 26,
      decoration: BoxDecoration(
        color: checked ? p.accent : Colors.transparent,
        borderRadius: BorderRadius.circular(7),
        border: Border.all(
          color: checked ? p.accent : const Color(0xFF777777),
          width: 2,
        ),
      ),
      child: checked
          ? const Icon(Icons.check_rounded, size: 20, color: Palette.onAccent)
          : null,
    );
    return Semantics(
      label: label,
      checked: checked,
      child: InkResponse(
        onTap: onTap,
        radius: 24,
        child: SizedBox(
          width: 40,
          height: 62,
          child: Center(
            child: burst
                ? TweenAnimationBuilder(
                    key: ValueKey(checked),
                    tween: Tween(begin: 0.0, end: 1.0),
                    duration: const Duration(milliseconds: 420),
                    builder: (context, value, child) => Transform.scale(
                      scale: value < 0.45
                          ? 0.85 + 0.37 * (value / 0.45)
                          : 1.22 - 0.22 * ((value - 0.45) / 0.55),
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(7),
                          boxShadow: [
                            BoxShadow(
                              color: p.accent.withValues(
                                alpha: 0.45 * (1 - value),
                              ),
                              spreadRadius: 14 * value,
                            ),
                          ],
                        ),
                        child: child,
                      ),
                    ),
                    child: box,
                  )
                : box,
          ),
        ),
      ),
    );
  }
}
