import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../core/util.dart';
import '../data/schema.dart';
import '../services/reminders.dart';
import '../services/sound.dart';
import 'edit_sheet.dart' show Dropdown;
import 'theme.dart';
import 'widgets.dart';

/// 通知或鬧鐘，二選一
class ReminderKindPicker extends StatelessWidget {
  const ReminderKindPicker({
    super.key,
    required this.isAlarm,
    required this.onChanged,
  });

  final bool isAlarm;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    spacing: 6,
    children: [
      for (final value in const [false, true])
        Flexible(
          child: PillChip(
            t(value ? '鬧鐘' : '通知'),
            small: true,
            selected: isAlarm == value,
            onTap: () => onChanged(value),
          ),
        ),
    ],
  );
}

class ReminderRow extends StatelessWidget {
  const ReminderRow({
    super.key,
    required this.label,
    required this.isAlarm,
    required this.onChanged,
    required this.onDelete,
  });

  final String label;
  final bool isAlarm;
  final ValueChanged<bool> onChanged;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) => Row(
    spacing: 6,
    children: [
      Expanded(
        child: Text(
          label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: TextStyle(fontSize: 14, color: context.pal.text),
        ),
      ),
      Flexible(
        flex: 2,
        child: Align(
          alignment: Alignment.centerRight,
          child: ReminderKindPicker(isAlarm: isAlarm, onChanged: onChanged),
        ),
      ),
      IconButton(
        tooltip: t('清除'),
        onPressed: onDelete,
        color: context.pal.muted,
        icon: const Icon(Icons.close, size: 18),
      ),
    ],
  );
}

/// 直接選一個時間來提醒，不必先打開完整編輯
Future<void> showReminderSheet(BuildContext context, String id) async {
  final todo = app.store.find(id);
  if (todo == null) return;
  await showSheet<void>(context, (_) => _ReminderSheet(todo: todo));
}

class _ReminderSheet extends StatefulWidget {
  const _ReminderSheet({required this.todo});
  final Todo todo;

  @override
  State<_ReminderSheet> createState() => _ReminderSheetState();
}

class _ReminderSheetState extends State<_ReminderSheet> {
  late DateTime _time = _nextHour();
  bool _isAlarm = true;

  static DateTime _nextHour() {
    final now = DateTime.now();
    return DateTime(now.year, now.month, now.day, now.hour + 1);
  }

  Future<void> _pickDate() async {
    final date = await showDatePicker(
      context: context,
      initialDate: _time,
      firstDate: DateTime.now(),
      lastDate: DateTime(2100),
    );
    if (date == null || !mounted) return;
    setState(
      () => _time = DateTime(
        date.year,
        date.month,
        date.day,
        _time.hour,
        _time.minute,
      ),
    );
  }

  Future<void> _pickTime() async {
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(_time),
    );
    if (time == null || !mounted) return;
    setState(
      () => _time = DateTime(
        _time.year,
        _time.month,
        _time.day,
        time.hour,
        time.minute,
      ),
    );
  }

  bool get _full =>
      (app.store.find(widget.todo.id)?['valarm'] as List? ?? const []).length >=
      maxReminders;

  void _save() {
    final todo = app.store.find(widget.todo.id);
    if (todo != null) {
      final base = reminderBase(todo);
      // 提醒存成「和開始時間差多久」，網頁版才讀得懂；還沒有時間的待辦就把這個時間當開始時間
      final minutes = base == null ? 0 : _time.difference(base).inMinutes;
      final trigger = minutes > 0 ? 'PT${minutes}M' : '-PT${-minutes}M';
      app.store.update(todo.id, {
        if (base == null) ...{'dtstart': localDateTime(_time), 'allDay': false},
        'valarm': [
          for (final alarm in (todo['valarm'] as List).cast<Map>())
            if (alarm['trigger'] != trigger) alarm,
          {'trigger': trigger, 'action': _isAlarm ? 'AUDIO' : 'DISPLAY'},
        ],
      });
      app.sound.play(Sfx.save);
    }
    Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    final past = !_time.isAfter(DateTime.now());
    final full = _full;
    Widget big(String label, String value, VoidCallback onTap) => Expanded(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 8),
          decoration: BoxDecoration(
            color: p.sidebar,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: p.border),
          ),
          child: Column(
            spacing: 4,
            children: [
              Text(label, style: TextStyle(fontSize: 12, color: p.muted)),
              FittedBox(
                child: Text(
                  value,
                  style: TextStyle(
                    fontSize: 24,
                    fontWeight: FontWeight.w600,
                    color: p.text,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
    return SheetFrame(
      title: Text(t('設定提醒')),
      actions: [
        SecondaryButton(t('取消'), onPressed: () => Navigator.pop(context)),
        FilledButton(
          onPressed: past || full ? null : _save,
          child: Text(t('加入')),
        ),
      ],
      children: [
        Text(
          widget.todo.summary,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: TextStyle(fontSize: 15, color: p.muted),
        ),
        const SizedBox(height: 14),
        Row(
          spacing: 10,
          children: [
            big(
              t('日期'),
              DateFormat.MMMEd(app.i18n.intlLocale).format(_time),
              _pickDate,
            ),
            big(t('時間'), DateFormat.Hm().format(_time), _pickTime),
          ],
        ),
        const SizedBox(height: 14),
        ReminderKindPicker(
          isAlarm: _isAlarm,
          onChanged: (value) => setState(() => _isAlarm = value),
        ),
        const SizedBox(height: 10),
        Hint(
          full
              ? t('一筆待辦最多 5 個提醒。')
              : past
              ? t('這個時間已經過了。')
              : t('通知：跳出一次。鬧鐘：播放音樂，直到你按停止。'),
        ),
      ],
    );
  }
}

/// 鬧鐘鈴聲與測試
Future<void> showReminderSettings(BuildContext context) =>
    showSheet<void>(context, (_) => const _ReminderSettings());

class _ReminderSettings extends StatefulWidget {
  const _ReminderSettings();

  @override
  State<_ReminderSettings> createState() => _ReminderSettingsState();
}

class _ReminderSettingsState extends State<_ReminderSettings> {
  bool _testing = false;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: app.reminders,
    builder: (context, _) => SheetFrame(
      title: Text(t('提醒與鬧鐘')),
      actions: [
        FilledButton(
          onPressed: () {
            setState(() => _testing = true);
            app.reminders.testAlarm(t('試響一次'));
          },
          child: Text(t('試響一次')),
        ),
      ],
      children: [
        FieldLabel(t('待辦有時間時，預設提醒'), top: 4),
        ListenableBuilder(
          listenable: app.settings,
          builder: (context, _) => Dropdown<int?>(
            value: app.settings.defaultReminder,
            items: {
              null: t('不要提醒'),
              0: t('事件當下'),
              15: t('15 分鐘前'),
              30: t('30 分鐘前'),
              for (final hours in const [1, 2, 3, 6, 12])
                hours * 60: hours == 1
                    ? t('1 小時前')
                    : t('{n} 小時前', {'n': hours}),
              1440: t('1 天前'),
            },
            onChanged: (value) => app.settings.defaultReminder = value,
          ),
        ),
        const SizedBox(height: 6),
        Hint(t('只有日期、沒有時間的待辦，前一天晚上 8 點提醒。')),
        FieldLabel(t('鬧鐘鈴聲')),
        Dropdown<String>(
          value: app.reminders.ringtone,
          items: {
            for (final entry in ringtones.entries) entry.key: t(entry.value),
          },
          onChanged: (value) => app.reminders.ringtone = value,
        ),
        const SizedBox(height: 14),
        Hint(
          app.reminders.blocked
              ? t('通知權限沒有開啟，提醒不會跳出來。請到手機的設定裡允許。')
              : _testing
              ? t('10 秒後會響，可以先關掉螢幕試試。')
              : t('通知：跳出一次。鬧鐘：播放音樂，直到你按停止。'),
        ),
      ],
    ),
  );
}
