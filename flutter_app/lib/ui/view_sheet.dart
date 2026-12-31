import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../data/schema.dart';
import '../data/todo_store.dart';
import 'edit_sheet.dart';
import 'theme.dart';
import 'widgets.dart';

/// 查看詳情（唯讀），可以接著進入完整編輯
Future<void> showTodoDetails(BuildContext context, String id) async {
  final todo = app.store.find(id);
  if (todo == null) return;
  final edit = await showSheet<bool>(context, (_) => _DetailSheet(todo: todo));
  if (edit == true && context.mounted) await showTodoEditor(context, id);
}

class _DetailSheet extends StatelessWidget {
  const _DetailSheet({required this.todo});
  final Todo todo;

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    Widget section(String label, Widget child) => Padding(
      padding: const EdgeInsets.only(top: 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: 3,
        children: [
          Text(label, style: TextStyle(fontSize: 12, color: p.muted)),
          child,
        ],
      ),
    );
    Widget field(String label, String value) => section(
      label,
      Text(
        value.isEmpty ? '—' : value,
        style: TextStyle(fontSize: 15, color: value.isEmpty ? p.muted : p.text),
      ),
    );
    Widget pair(Widget left, Widget right) => Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: 20,
      children: [
        Expanded(child: left),
        Expanded(child: right),
      ],
    );
    final priority = todo['priority'] as num?;
    final visibility = todo['visibility'] as String;
    return SheetFrame(
      title: Text(t('查看詳情')),
      actions: [
        SecondaryButton(t('關閉'), onPressed: () => Navigator.pop(context)),
        FilledButton(
          onPressed: () => Navigator.pop(context, true),
          child: Text(t('編輯')),
        ),
      ],
      children: [
        Text(
          todo.summary,
          style: TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.w600,
            color: p.text,
          ),
        ),
        if (todo.description.isNotEmpty)
          Container(
            margin: const EdgeInsets.only(top: 8),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(
              color: p.input,
              borderRadius: BorderRadius.circular(8),
            ),
            child: SelectableText(
              todo.description,
              style: TextStyle(fontSize: 14, height: 1.6, color: p.text),
            ),
          ),
        pair(
          field(t('時間分類'), t(bucketLabels[todo.bucket] ?? todo.bucket)),
          field(
            t('優先度'),
            priority == null ? '' : t(priorityLabels[priority] ?? '$priority'),
          ),
        ),
        section(
          t('標籤'),
          todo.categories.isEmpty
              ? Text('—', style: TextStyle(color: p.muted))
              : Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    for (final label in todo.categories)
                      PillChip(
                        t(label),
                        small: true,
                        selected: true,
                        color: p.tag,
                        onTap: null,
                      ),
                  ],
                ),
        ),
        pair(
          field(t('截止日'), todo['due'] as String? ?? ''),
          field(t('地點'), todo['location'] as String),
        ),
        pair(
          field(t('開始時間'), formatTodoTime(todo['dtstart'])),
          field(t('結束時間'), formatTodoTime(todo['dtend'])),
        ),
        pair(
          field(
            t('提醒'),
            todo.alarms.isEmpty
                ? ''
                : t('{n} 個提醒', {'n': todo.alarms.length}),
          ),
          field(t('隱私'), t(visibilityLabels[visibility] ?? visibility)),
        ),
      ],
    );
  }
}
