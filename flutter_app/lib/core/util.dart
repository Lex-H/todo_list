import 'dart:math';

final _random = Random();

/// 目前時間的 UTC ISO 字串，精確到毫秒，格式和網頁版的 toISOString() 相同，
/// 這樣兩邊寫進雲端的時間才能直接用字串比大小。
String nowIso([DateTime? time]) => DateTime.fromMillisecondsSinceEpoch(
  (time ?? DateTime.now()).millisecondsSinceEpoch,
  isUtc: true,
).toIso8601String();

String randomSuffix([int length = 6]) => List.generate(
  length,
  (_) => _random.nextInt(36).toRadixString(36),
).join();

/// 新待辦、紀錄用的 id，格式同網頁版。
String newId() => '${DateTime.now().millisecondsSinceEpoch}-${randomSuffix()}';

String _pad(int n) => n.toString().padLeft(2, '0');

/// 'YYYY-MM-DD'（本地日期）
String localDate(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${_pad(d.month)}-${_pad(d.day)}';

/// 'YYYY-MM-DDTHH:mm'（本地時間）
String localDateTime(DateTime d) =>
    '${localDate(d)}T${_pad(d.hour)}:${_pad(d.minute)}';

/// UTC 日期，網頁版用它計算每日額度與廣告次數
String utcDate() => nowIso().substring(0, 10);
