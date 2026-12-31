import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../services/reminders.dart';
import 'theme.dart';
import 'widgets.dart';

/// 鬧鐘響的時候蓋住整個畫面，直到按停止或延後
class AlarmHost extends StatelessWidget {
  const AlarmHost({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: app.reminders,
    child: child,
    builder: (context, child) {
      final ringing = app.reminders.ringing;
      return Stack(
        children: [
          child!,
          if (ringing.isNotEmpty) Positioned.fill(child: _AlarmPage(ringing)),
        ],
      );
    },
  );
}

class _AlarmPage extends StatelessWidget {
  const _AlarmPage(this.items);
  final List<Reminder> items;

  static const _shown = 3; // 同時響的太多時，其餘只顯示數量，不用捲動

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    return Material(
      color: p.background,
      child: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                children: [
                  const Spacer(),
                  CharacterAvatar(app.settings.character.image, size: 96),
                  const SizedBox(height: 20),
                  Text(
                    DateFormat.Hm().format(items.first.at),
                    style: TextStyle(
                      fontSize: 60,
                      height: 1.1,
                      fontWeight: FontWeight.w300,
                      color: p.accent,
                    ),
                  ),
                  const SizedBox(height: 12),
                  for (final item in items.take(_shown))
                    Padding(
                      padding: const EdgeInsets.only(bottom: 6),
                      child: Text(
                        item.title.isEmpty ? t('（未命名任務）') : item.title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 22, color: p.text),
                      ),
                    ),
                  if (items.length > _shown)
                    Text(
                      '+${items.length - _shown}',
                      style: TextStyle(fontSize: 16, color: p.muted),
                    ),
                  const Spacer(),
                  SizedBox(
                    width: double.infinity,
                    height: 60,
                    child: FilledButton(
                      onPressed: app.reminders.stop,
                      child: Text(
                        t('停止'),
                        style: const TextStyle(fontSize: 20),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  SizedBox(
                    width: double.infinity,
                    height: 52,
                    child: SecondaryButton(
                      t('10 分鐘後再響'),
                      onPressed: app.reminders.snooze,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
