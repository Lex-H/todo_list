import 'dart:convert';
import 'dart:math';

import '../core/util.dart';
import 'schema.dart';
import 'todo_store.dart';

/// 匯出、匯入，檔案格式和網頁版相同，兩邊可以互相匯入。

String exportJson(TodoStore store) => const JsonEncoder.withIndent('  ')
    .convert({
      'version': Schema.version,
      'exportedAt': nowIso(),
      'todos': store.todos,
      'labels': store.labels,
    });

/// 格式不正確時丟出 [FormatException]
({List<Map<String, dynamic>> todos, List<String>? labels}) parseJson(
  String text,
) {
  final data = jsonDecode(text);
  if (data is! Map || data['todos'] is! List) throw const FormatException();
  return (
    todos: [
      for (final item in data['todos'] as List)
        if (item is Map) Map<String, dynamic>.from(item),
    ],
    labels: data['labels'] is List
        ? TodoStore.cleanLabels(data['labels'])
        : null,
  );
}

// === iCal ===

String _escape(String s) => s
    .replaceAll(r'\', r'\\')
    .replaceAll(';', r'\;')
    .replaceAll(',', r'\,')
    .replaceAll('\n', r'\n');

String _unescape(String s) => s.replaceAllMapped(
  RegExp(r'\\(.)'),
  (match) => match[1]!.toLowerCase() == 'n' ? '\n' : match[1]!,
);

String _toIcalTime(String iso) =>
    iso.replaceAll(RegExp(r'\.\d+'), '').replaceAll(RegExp('[-:]'), '');

String? _fromIcalTime(String? text) {
  final match = RegExp(r'^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z?))?')
      .firstMatch(text ?? '');
  if (match == null) return null;
  final date = '${match[1]}-${match[2]}-${match[3]}';
  if (match[4] == null) return date;
  return '${date}T${match[4]}:${match[5]}:${match[6]}${match[7]}';
}

/// 一行最多 75 個位元組，而且不能從一個字的中間切開
String _fold(String line) {
  final out = StringBuffer();
  var bytes = 0;
  for (final rune in line.runes) {
    final char = String.fromCharCode(rune);
    final size = utf8.encode(char).length;
    if (bytes + size > 74) {
      out.write('\r\n ');
      bytes = 1;
    }
    out.write(char);
    bytes += size;
  }
  return '$out';
}

String exportIcal(List<Todo> todos) {
  final lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Starwish//Todo List//ZH',
    'CALSCALE:GREGORIAN',
  ];
  void text(String name, Object? value) {
    if (value is String && value.isNotEmpty) {
      lines.add(_fold('$name:${_escape(value)}'));
    }
  }

  void time(String name, Object? value) {
    if (value is String) lines.add('$name:${_toIcalTime(value)}');
  }

  for (final item in todos) {
    lines
      ..add('BEGIN:VTODO')
      ..add('UID:${item['uid']}');
    time('DTSTAMP', item['created']);
    time('CREATED', item['created']);
    time('LAST-MODIFIED', item['lastModified']);
    lines.add(_fold('SUMMARY:${_escape(item.summary)}'));
    text('DESCRIPTION', item['description']);
    text('LOCATION', item['location']);
    if (item['due'] != null) {
      lines.add(
        'DUE;VALUE=DATE:${(item['due'] as String).replaceAll('-', '')}',
      );
    }
    time('DTSTART', item['dtstart']);
    time('DTEND', item['dtend']);
    lines.add('STATUS:${item['status']}');
    if (item['priority'] != null) lines.add('PRIORITY:${item['priority']}');
    lines.add('PERCENT-COMPLETE:${item['percentComplete']}');
    if (item.categories.isNotEmpty) {
      lines.add(_fold('CATEGORIES:${item.categories.map(_escape).join(',')}'));
    }
    if (item['rrule'] != null) lines.add('RRULE:${item['rrule']}');
    time('COMPLETED', item['completedAt']);
    for (final alarm in (item['valarm'] as List).cast<Map>()) {
      lines.addAll([
        'BEGIN:VALARM',
        'TRIGGER:${alarm['trigger']}',
        'ACTION:${alarm['action'] == 'AUDIO' ? 'AUDIO' : 'DISPLAY'}',
        'END:VALARM',
      ]);
    }
    lines.add('END:VTODO');
  }
  lines.add('END:VCALENDAR');
  return '${lines.join('\r\n')}\r\n';
}

List<Todo> parseIcal(String text) => [
  for (final block
      in text.split(RegExp('BEGIN:VTODO', caseSensitive: false)).skip(1))
    ?_parseBlock(block.split(RegExp('END:VTODO', caseSensitive: false)).first),
];

Todo? _parseBlock(String block) {
  final fields = <String, String>{};
  final alarms = <Map<String, String>>[];
  var inAlarm = false;
  for (final line
      in block.replaceAll(RegExp(r'\r?\n[ \t]'), '').split(RegExp(r'\r?\n'))) {
    final separator = line.indexOf(':');
    if (separator < 1) continue;
    final key = line.substring(0, separator).split(';').first.toUpperCase();
    final value = line.substring(separator + 1);
    if (key == 'BEGIN') inAlarm = value.toUpperCase() == 'VALARM';
    if (key == 'END') inAlarm = false;
    if (inAlarm) {
      // 提醒裡的 DESCRIPTION 等欄位不能蓋掉待辦本身的
      if (key == 'TRIGGER') alarms.add({'trigger': value, 'action': 'DISPLAY'});
      if (key == 'ACTION' && value == 'AUDIO') {
        alarms.lastOrNull?['action'] = 'AUDIO';
      }
      continue;
    }
    fields[key] = value;
  }
  final summary = fields['SUMMARY'] ?? '';
  if (summary.isEmpty) return null;
  final due = _fromIcalTime(fields['DUE']);
  return Schema.migrate({
    'id': newId(),
    'uid': fields['UID'],
    'summary': _unescape(summary),
    'description': _unescape(fields['DESCRIPTION'] ?? ''),
    'location': _unescape(fields['LOCATION'] ?? ''),
    'due': due?.substring(0, min(10, due.length)),
    'dtstart': _fromIcalTime(fields['DTSTART']),
    'dtend': _fromIcalTime(fields['DTEND']),
    'status': fields['STATUS'],
    'completed': fields['STATUS'] == 'COMPLETED',
    'priority': int.tryParse(fields['PRIORITY'] ?? ''),
    'percentComplete': int.tryParse(fields['PERCENT-COMPLETE'] ?? ''),
    'categories': [
      for (final part in (fields['CATEGORIES'] ?? '').split(
        RegExp(r'(?<!\\),'),
      ))
        if (part.trim().isNotEmpty) _unescape(part.trim()),
    ],
    'rrule': fields['RRULE'],
    'created': _fromIcalTime(fields['CREATED']),
    'lastModified': _fromIcalTime(fields['LAST-MODIFIED']),
    'completedAt': _fromIcalTime(fields['COMPLETED']),
    'valarm': alarms,
  });
}
