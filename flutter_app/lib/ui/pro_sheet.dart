import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../services/sound.dart';
import '../services/toasts.dart';
import 'theme.dart';
import 'widgets.dart';

Future<void> showPro(BuildContext context) =>
    showSheet<void>(context, (_) => const _ProSheet());

/// Pro 預約表單（Google Apps Script）
final _registerUrl = Uri.parse(
  'https://script.google.com/macros/s/AKfycbzOYiRNeV3vh9wK60DMamOjuM5vc8FxdAOAiHhNNJauF4EmtIslb2YOEegDuvHaE70cJQ/exec',
);
final _ratesUrl = Uri.parse(
  'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
);

const _currencies = {
  'zh-TW': (code: 'TWD', decimals: 0, fallback: 32.0),
  'ja': (code: 'JPY', decimals: 0, fallback: 155.0),
  'zh-CN': (code: 'CNY', decimals: 1, fallback: 7.3),
  'de': (code: 'EUR', decimals: 2, fallback: 0.92),
  'fr': (code: 'EUR', decimals: 2, fallback: 0.92),
  'es': (code: 'EUR', decimals: 2, fallback: 0.92),
};

Map<String, dynamic>? _rates; // 這次開啟 App 期間查到的匯率

class _ProSheet extends StatefulWidget {
  const _ProSheet();

  @override
  State<_ProSheet> createState() => _ProSheetState();
}

class _ProSheetState extends State<_ProSheet> {
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _line = TextEditingController();
  String _status = '';
  bool _failed = false;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    if (_rates == null && _currencies.containsKey(app.i18n.lang)) _loadRates();
  }

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _line.dispose();
    super.dispose();
  }

  Future<void> _loadRates() async {
    try {
      final response = await http
          .get(_ratesUrl)
          .timeout(const Duration(seconds: 8));
      _rates =
          (jsonDecode(response.body) as Map)['usd'] as Map<String, dynamic>;
      if (mounted) setState(() {});
    } catch (_) {
      // 查不到匯率時用固定的估計值
    }
  }

  String get _price {
    final currency = _currencies[app.i18n.lang];
    if (currency == null) return r'$3';
    final rate = _rates?[currency.code.toLowerCase()];
    return NumberFormat.simpleCurrency(
      locale: app.i18n.intlLocale,
      name: currency.code,
      decimalDigits: currency.decimals,
    ).format(3 * (rate is num ? rate : currency.fallback));
  }

  void _report(String text, {bool failed = false}) => setState(() {
    _status = text;
    _failed = failed;
  });

  Future<void> _submit() async {
    final name = _name.text.trim();
    final email = _email.text.trim();
    if (name.isEmpty) return _report(t('請填寫姓名或暱稱。'));
    if (!RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(email)) {
      return _report(t('請填寫正確的 Email。'));
    }
    _busy = true;
    _report(t('送出中…'));
    try {
      final response = await http
          .post(
            _registerUrl,
            headers: {'Content-Type': 'text/plain;charset=utf-8'},
            body: jsonEncode({
              'name': name,
              'email': email,
              'lineId': _line.text.trim(),
            }),
          )
          .timeout(const Duration(seconds: 30));
      // Apps Script 收到後會回 302 轉址
      if (response.statusCode >= 400) throw Exception(response.statusCode);
      if (!mounted) return;
      app.sound.play(Sfx.save);
      app.toasts.show(ToastItem(ToastKind.plain, t('已送出')));
      Navigator.pop(context);
    } catch (_) {
      if (!mounted) return;
      _busy = false;
      _report(t('送出失敗，請稍後再試。'), failed: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    final local = _currencies.containsKey(app.i18n.lang);
    return SheetFrame(
      title: Row(
        spacing: 8,
        children: [
          Flexible(child: Text(t('星願 Pro'))),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
            decoration: BoxDecoration(
              color: p.accent,
              borderRadius: BorderRadius.circular(6),
            ),
            child: const Text(
              'PRO',
              style: TextStyle(
                fontSize: 10,
                fontWeight: FontWeight.w800,
                color: Palette.onAccent,
              ),
            ),
          ),
        ],
      ),
      children: [
        _Tier(t('免費版'), t('永久免費'), [t('無限任務'), t('AI 語音對話每日 3 次'), t('含廣告')]),
        _Tier(t('看廣告換額度'), t('免費'), [t('觀看廣告，換取 3 次 AI 語音額度')]),
        _Tier(t('Pro 訂閱'), '$_price${local ? r'（≈ $3）' : ''} ${t('/ 月')}', [
          t('無廣告'),
          t('更多 AI 語音額度'),
          t('多裝置同步'),
        ], highlight: true),
        const SizedBox(height: 14),
        Text(
          t('此功能開發中，可先預約'),
          style: TextStyle(
            fontSize: 15,
            fontWeight: FontWeight.w700,
            color: p.text,
          ),
        ),
        Hint(t('留下聯絡方式，上線時第一時間通知你。')),
        _field('姓名或暱稱 *', _name, 50),
        _field('Email *', _email, 100, keyboard: TextInputType.emailAddress),
        _field('Line（選填）', _line, 50),
        const SizedBox(height: 14),
        Row(
          spacing: 10,
          children: [
            Expanded(
              child: Text(
                _status,
                style: TextStyle(
                  fontSize: 13,
                  color: _failed ? Palette.danger : p.muted,
                ),
              ),
            ),
            Flexible(
              child: Align(
                alignment: Alignment.centerRight,
                child: FilledButton(
                  onPressed: _busy ? null : _submit,
                  child: Text(t('預約通知我')),
                ),
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _field(
    String label,
    TextEditingController controller,
    int maxLength, {
    TextInputType? keyboard,
  }) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      FieldLabel(t(label), top: 12),
      TextField(
        controller: controller,
        maxLength: maxLength,
        keyboardType: keyboard,
        style: TextStyle(color: context.pal.text),
        decoration: const InputDecoration(counterText: ''),
      ),
    ],
  );
}

class _Tier extends StatelessWidget {
  const _Tier(this.name, this.price, this.features, {this.highlight = false});
  final String name;
  final String price;
  final List<String> features;
  final bool highlight;

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    return Container(
      margin: const EdgeInsets.only(top: 10),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      decoration: BoxDecoration(
        color: highlight
            ? Color.alphaBlend(p.accent.withValues(alpha: 0.05), p.card)
            : p.input,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: highlight ? p.accent : p.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: 5,
        children: [
          Row(
            spacing: 8,
            children: [
              Expanded(
                child: Text(
                  name,
                  style: TextStyle(fontWeight: FontWeight.w700, color: p.text),
                ),
              ),
              Text(
                price,
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: highlight ? FontWeight.w700 : FontWeight.w400,
                  color: highlight ? p.accent : p.muted,
                ),
              ),
            ],
          ),
          for (final feature in features)
            Text('·  $feature', style: TextStyle(fontSize: 13, color: p.muted)),
        ],
      ),
    );
  }
}
