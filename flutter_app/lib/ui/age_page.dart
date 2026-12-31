import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import 'theme.dart';

class AgeGatePage extends StatefulWidget {
  const AgeGatePage({required this.blocked, super.key});

  final bool blocked;

  @override
  State<AgeGatePage> createState() => _AgeGatePageState();
}

class _AgeGatePageState extends State<AgeGatePage> {
  int? _year, _month, _day;
  bool _invalid = false;

  void _submit() {
    final (y, m, d) = (_year, _month, _day);
    if (y != null && m != null && d != null) {
      final birth = DateTime(y, m, d);
      // DateTime 會把 2/30 換成 3/2，月份不同就代表日期不存在
      if (birth.month == m && !birth.isAfter(DateTime.now())) {
        app.age.submit(birth);
        return;
      }
    }
    setState(() => _invalid = true);
  }

  Widget _select(
    String label,
    int? value,
    Iterable<int> options,
    ValueChanged<int?> onChanged,
  ) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    spacing: 6,
    children: [
      Text(t(label), style: TextStyle(fontSize: 13, color: context.pal.muted)),
      DropdownButtonFormField<int>(
        key: ValueKey(label),
        initialValue: value,
        isExpanded: true,
        menuMaxHeight: 300,
        dropdownColor: context.pal.card,
        items: [
          for (final n in options)
            DropdownMenuItem(value: n, child: Text('$n')),
        ],
        onChanged: (v) {
          onChanged(v);
          setState(() => _invalid = false);
        },
      ),
    ],
  );

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    final blocked = widget.blocked;
    final year = DateTime.now().year;
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: Container(
              constraints: const BoxConstraints(maxWidth: 380),
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: p.card,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: p.border),
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                spacing: 14,
                children: [
                  Text(
                    t('年齡確認'),
                    style: TextStyle(
                      fontSize: 20,
                      fontWeight: FontWeight.w700,
                      color: p.text,
                    ),
                  ),
                  Text(
                    t(
                      blocked
                          ? '很抱歉，本服務僅限 18 歲以上使用。'
                          : '請填寫你的出生日期。只用來確認年齡，不會儲存。',
                    ),
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 14, color: p.muted),
                  ),
                  if (!blocked) ...[
                    Row(
                      spacing: 8,
                      children: [
                        Expanded(
                          flex: 4,
                          child: _select('出生年', _year, [
                            for (var y = year; y >= year - 110; y--) y,
                          ], (v) => _year = v),
                        ),
                        Expanded(
                          flex: 3,
                          child: _select('出生月', _month, [
                            for (var m = 1; m <= 12; m++) m,
                          ], (v) => _month = v),
                        ),
                        Expanded(
                          flex: 3,
                          child: _select('出生日', _day, [
                            for (var d = 1; d <= 31; d++) d,
                          ], (v) => _day = v),
                        ),
                      ],
                    ),
                    if (_invalid)
                      Text(
                        t('請選擇完整且正確的日期。'),
                        style: const TextStyle(
                          fontSize: 13,
                          color: Palette.danger,
                        ),
                      ),
                    FilledButton(onPressed: _submit, child: Text(t('確認年齡'))),
                  ],
                  TextButton(onPressed: app.signOut, child: Text(t('登出'))),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
