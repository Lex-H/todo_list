// === 多語系 (i18n) ===
// 以繁體中文原文作為 key；zh-TW 直接回傳原文，其他語言查表，查不到就退回原文。
// 靜態 HTML 文字由 applyI18n() 掃描 DOM 自動替換（不需在 HTML 加標記）；
// 程式動態產生的文字用 t('原文 {參數}', { 參數: 值 })。
(function () {
    const LANGS = [
        { code: 'zh-TW', name: '繁體中文' },
        { code: 'en', name: 'English' },
        { code: 'ja', name: '日本語' },
        { code: 'zh-CN', name: '简体中文' },
        { code: 'de', name: 'Deutsch' },
        { code: 'fr', name: 'Français' },
        { code: 'es', name: 'Español' },
    ];
    const LANG_EN_NAMES = {
        'zh-TW': 'Traditional Chinese', 'zh-CN': 'Simplified Chinese', en: 'English',
        ja: 'Japanese', de: 'German', fr: 'French', es: 'Spanish',
    };
    const STORAGE = 'sw_lang';
    const CHOSEN = 'sw_lang_chosen';
    // 欄位順序：en, ja, zh-CN, de, fr, es
    const ORDER = ['en', 'ja', 'zh-CN', 'de', 'fr', 'es'];
    const TABLE = {
        '星願清單': ['Starwish', 'スターウィッシュ', '星愿清单', 'Starwish', 'Starwish', 'Starwish'],
        'Inbox 蒐集箱': ['Inbox', 'インボックス', 'Inbox 收集箱', 'Eingang', 'Boîte de réception', 'Bandeja de entrada'],
        '今天': ['Today', '今日', '今天', 'Heute', "Aujourd'hui", 'Hoy'],
        '本周': ['This week', '今週', '本周', 'Diese Woche', 'Cette semaine', 'Esta semana'],
        '本月': ['This month', '今月', '本月', 'Dieser Monat', 'Ce mois-ci', 'Este mes'],
        '其他': ['Other', 'その他', '其他', 'Sonstiges', 'Autre', 'Otros'],
        '標籤': ['Labels', 'ラベル', '标签', 'Labels', 'Étiquettes', 'Etiquetas'],
        '主選單': ['Main menu', 'メインメニュー', '主菜单', 'Hauptmenü', 'Menu principal', 'Menú principal'],
        '上一步': ['Undo', '元に戻す', '上一步', 'Rückgängig', 'Annuler', 'Deshacer'],
        '下一步': ['Redo', 'やり直す', '下一步', 'Wiederholen', 'Rétablir', 'Rehacer'],
        '設定': ['Settings', '設定', '设置', 'Einstellungen', 'Paramètres', 'Ajustes'],
        '升級 Pro': ['Upgrade to Pro', 'Pro にアップグレード', '升级 Pro', 'Auf Pro upgraden', 'Passer à Pro', 'Mejorar a Pro'],
        '開始語音對話': ['Start voice chat', '音声チャットを開始', '开始语音对话', 'Sprachchat starten', 'Démarrer le chat vocal', 'Iniciar chat de voz'],
        '語音對話': ['Voice chat', '音声チャット', '语音对话', 'Sprachchat', 'Chat vocal', 'Chat de voz'],
        '新增任務': ['Add task', 'タスクを追加', '新增任务', 'Aufgabe hinzufügen', 'Ajouter une tâche', 'Añadir tarea'],
        '新增一個任務...': ['Add a task...', 'タスクを追加...', '新增一个任务...', 'Aufgabe hinzufügen...', 'Ajouter une tâche...', 'Añadir una tarea...'],
        '新增': ['Add', '追加', '新增', 'Hinzufügen', 'Ajouter', 'Añadir'],
        '切換視圖': ['Switch view', 'ビューを切り替え', '切换视图', 'Ansicht wechseln', 'Changer de vue', 'Cambiar vista'],
        '主要導覽': ['Primary navigation', 'メインナビゲーション', '主要导航', 'Hauptnavigation', 'Navigation principale', 'Navegación principal'],
        '復原': ['Undo', '元に戻す', '撤销', 'Rückgängig', 'Annuler', 'Deshacer'],
        '重做': ['Redo', 'やり直す', '重做', 'Wiederholen', 'Rétablir', 'Rehacer'],
        '新增空白任務': ['Add blank task', '空のタスクを追加', '新增空白任务', 'Leere Aufgabe hinzufügen', 'Ajouter une tâche vide', 'Añadir tarea vacía'],
        '關閉': ['Close', '閉じる', '关闭', 'Schließen', 'Fermer', 'Cerrar'],
        '填入自己的 Gemini API Key，或留空使用每日免費額度。': ['Enter your own Gemini API key, or leave it blank to use the daily free quota.', '自分の Gemini API キーを入力するか、空欄のまま毎日の無料枠を使えます。', '填入自己的 Gemini API Key，或留空使用每日免费额度。', 'Gib deinen eigenen Gemini-API-Schlüssel ein oder lass das Feld leer, um das tägliche Gratis-Kontingent zu nutzen.', "Saisissez votre propre clé API Gemini, ou laissez vide pour utiliser le quota gratuit quotidien.", 'Introduce tu propia clave de API de Gemini, o déjala vacía para usar la cuota gratuita diaria.'],
        'Gemini API Key（選填）': ['Gemini API key (optional)', 'Gemini API キー（任意）', 'Gemini API Key（选填）', 'Gemini-API-Schlüssel (optional)', 'Clé API Gemini (facultatif)', 'Clave de API de Gemini (opcional)'],
        '輸入 API Key（留空使用免費額度）': ['Enter API key (blank = free quota)', 'API キーを入力（空欄で無料枠）', '输入 API Key（留空使用免费额度）', 'API-Schlüssel eingeben (leer = Gratis-Kontingent)', 'Saisir la clé API (vide = quota gratuit)', 'Introduce la clave (vacío = cuota gratuita)'],
        '顯示': ['Show', '表示', '显示', 'Anzeigen', 'Afficher', 'Mostrar'],
        '隱藏': ['Hide', '非表示', '隐藏', 'Verbergen', 'Masquer', 'Ocultar'],
        '清除': ['Clear', 'クリア', '清除', 'Löschen', 'Effacer', 'Borrar'],
        '儲存': ['Save', '保存', '保存', 'Speichern', 'Enregistrer', 'Guardar'],
        '主題標籤': ['Topic labels', 'テーマラベル', '主题标签', 'Themen-Labels', 'Étiquettes de thème', 'Etiquetas de tema'],
        '新增標籤…': ['Add label…', 'ラベルを追加…', '新增标签…', 'Label hinzufügen…', 'Ajouter une étiquette…', 'Añadir etiqueta…'],
        '本機儲存': ['Local storage', 'ローカル保存', '本机存储', 'Lokaler Speicher', 'Stockage local', 'Almacenamiento local'],
        '使用瀏覽器暫存': ['Using browser storage', 'ブラウザの保存領域を使用中', '使用浏览器暂存', 'Browser-Speicher wird verwendet', 'Stockage du navigateur utilisé', 'Usando el almacenamiento del navegador'],
        '啟用本機儲存': ['Enable local storage', 'ローカル保存を有効化', '启用本机存储', 'Lokalen Speicher aktivieren', 'Activer le stockage local', 'Activar almacenamiento local'],
        '資料備份': ['Data backup', 'データのバックアップ', '数据备份', 'Datensicherung', 'Sauvegarde des données', 'Copia de seguridad'],
        '匯出 JSON': ['Export JSON', 'JSON をエクスポート', '导出 JSON', 'JSON exportieren', 'Exporter en JSON', 'Exportar JSON'],
        '匯出 iCal': ['Export iCal', 'iCal をエクスポート', '导出 iCal', 'iCal exportieren', 'Exporter en iCal', 'Exportar iCal'],
        '匯入 JSON': ['Import JSON', 'JSON をインポート', '导入 JSON', 'JSON importieren', 'Importer un JSON', 'Importar JSON'],
        '匯入 iCal': ['Import iCal', 'iCal をインポート', '导入 iCal', 'iCal importieren', 'Importer un iCal', 'Importar iCal'],
        '清除過去對話': ['Clear past chats', '過去のチャットを削除', '清除过去对话', 'Frühere Chats löschen', 'Effacer les anciens chats', 'Borrar chats anteriores'],
        '刪除所有待辦事項': ['Delete all tasks', 'すべてのタスクを削除', '删除所有待办事项', 'Alle Aufgaben löschen', 'Supprimer toutes les tâches', 'Eliminar todas las tareas'],
        '廣告顯示': ['Ads', '広告表示', '广告显示', 'Werbung', 'Publicités', 'Anuncios'],
        '廣告已開啟（預設）': ['Ads are on (default)', '広告はオンです（初期設定）', '广告已开启（默认）', 'Werbung ist an (Standard)', 'Publicités activées (par défaut)', 'Anuncios activados (predeterminado)'],
        '關閉廣告': ['Turn off ads', '広告をオフにする', '关闭广告', 'Werbung ausschalten', 'Désactiver les publicités', 'Desactivar anuncios'],
        '關閉廣告需輸入管理員密碼，變更於下次重新整理後生效。': ['Turning off ads requires the admin password; the change takes effect after the next refresh.', '広告をオフにするには管理者パスワードが必要です。変更は次回の再読み込み後に反映されます。', '关闭广告需输入管理员密码，更改将在下次刷新后生效。', 'Zum Ausschalten der Werbung ist das Admin-Passwort nötig; die Änderung gilt nach dem nächsten Neuladen.', "La désactivation des publicités nécessite le mot de passe administrateur ; elle prend effet au prochain rechargement.", 'Desactivar los anuncios requiere la contraseña de administrador; el cambio se aplica tras recargar la página.'],
        '支持開發': ['Support development', '開発を支援', '支持开发', 'Entwicklung unterstützen', 'Soutenir le développement', 'Apoya el desarrollo'],
        '點擊廣告贊助開發者，讓這個專案持續進化': ['Click an ad to support the developer and keep this project evolving', '広告をクリックして開発者を支援し、このプロジェクトの進化を支えてください', '点击广告赞助开发者，让这个项目持续进化', 'Klicke auf eine Anzeige, um den Entwickler zu unterstützen und das Projekt weiterzubringen', "Cliquez sur une publicité pour soutenir le développeur et faire évoluer ce projet", 'Haz clic en un anuncio para apoyar al desarrollador y que el proyecto siga mejorando'],
        '贊助開發者': ['Support the developer', '開発者を支援', '赞助开发者', 'Entwickler unterstützen', 'Soutenir le développeur', 'Apoyar al desarrollador'],
        '完整編輯': ['Full edit', '詳細編集', '完整编辑', 'Vollständig bearbeiten', 'Modification complète', 'Edición completa'],
        '標題': ['Title', 'タイトル', '标题', 'Titel', 'Titre', 'Título'],
        '任務標題': ['Task title', 'タスク名', '任务标题', 'Aufgabentitel', 'Titre de la tâche', 'Título de la tarea'],
        '備註': ['Notes', 'メモ', '备注', 'Notizen', 'Notes', 'Notas'],
        '備註（選填）': ['Notes (optional)', 'メモ（任意）', '备注（选填）', 'Notizen (optional)', 'Notes (facultatif)', 'Notas (opcional)'],
        '時間分類': ['Time category', '時間の分類', '时间分类', 'Zeitkategorie', 'Catégorie de temps', 'Categoría de tiempo'],
        '截止日': ['Due date', '期限', '截止日', 'Fälligkeitsdatum', "Date d'échéance", 'Fecha límite'],
        '優先度': ['Priority', '優先度', '优先级', 'Priorität', 'Priorité', 'Prioridad'],
        '無': ['None', 'なし', '无', 'Keine', 'Aucune', 'Ninguna'],
        '1 最高': ['1 Highest', '1 最高', '1 最高', '1 Höchste', '1 Très haute', '1 Máxima'],
        '3 高': ['3 High', '3 高', '3 高', '3 Hoch', '3 Haute', '3 Alta'],
        '5 中': ['5 Medium', '5 中', '5 中', '5 Mittel', '5 Moyenne', '5 Media'],
        '7 低': ['7 Low', '7 低', '7 低', '7 Niedrig', '7 Basse', '7 Baja'],
        '9 最低': ['9 Lowest', '9 最低', '9 最低', '9 Niedrigste', '9 Très basse', '9 Mínima'],
        '開始時間': ['Start time', '開始時刻', '开始时间', 'Startzeit', 'Heure de début', 'Hora de inicio'],
        '結束時間': ['End time', '終了時刻', '结束时间', 'Endzeit', 'Heure de fin', 'Hora de fin'],
        '全天事件': ['All-day event', '終日イベント', '全天事件', 'Ganztägiger Termin', 'Événement sur toute la journée', 'Evento de todo el día'],
        '地點': ['Location', '場所', '地点', 'Ort', 'Lieu', 'Lugar'],
        '地點（選填）': ['Location (optional)', '場所（任意）', '地点（选填）', 'Ort (optional)', 'Lieu (facultatif)', 'Lugar (opcional)'],
        '此事件不佔用時間（Free）': ['This event does not block time (Free)', 'このイベントは時間を占有しない（空き）', '此事件不占用时间（Free）', 'Dieser Termin blockiert keine Zeit (Frei)', "Cet événement n'occupe pas de temps (Libre)", 'Este evento no ocupa tiempo (Libre)'],
        '隱私': ['Privacy', 'プライバシー', '隐私', 'Datenschutz', 'Confidentialité', 'Privacidad'],
        '私人': ['Private', '非公開', '私人', 'Privat', 'Privé', 'Privado'],
        '公開': ['Public', '公開', '公开', 'Öffentlich', 'Public', 'Público'],
        '機密': ['Confidential', '機密', '机密', 'Vertraulich', 'Confidentiel', 'Confidencial'],
        '提醒': ['Reminders', 'リマインダー', '提醒', 'Erinnerungen', 'Rappels', 'Recordatorios'],
        '+ 新增提醒': ['+ Add reminder', '+ リマインダーを追加', '+ 新增提醒', '+ Erinnerung hinzufügen', '+ Ajouter un rappel', '+ Añadir recordatorio'],
        '事件當下': ['At time of event', 'イベント時', '事件当下', 'Zum Zeitpunkt', "Au moment de l'événement", 'En el momento del evento'],
        '15 分鐘前': ['15 minutes before', '15分前', '15 分钟前', '15 Minuten vorher', '15 minutes avant', '15 minutos antes'],
        '30 分鐘前': ['30 minutes before', '30分前', '30 分钟前', '30 Minuten vorher', '30 minutes avant', '30 minutos antes'],
        '1 小時前': ['1 hour before', '1時間前', '1 小时前', '1 Stunde vorher', '1 heure avant', '1 hora antes'],
        '1 天前': ['1 day before', '1日前', '1 天前', '1 Tag vorher', '1 jour avant', '1 día antes'],
        '取消': ['Cancel', 'キャンセル', '取消', 'Abbrechen', 'Annuler', 'Cancelar'],
        '查看詳情': ['View details', '詳細を見る', '查看详情', 'Details ansehen', 'Voir les détails', 'Ver detalles'],
        '編輯': ['Edit', '編集', '编辑', 'Bearbeiten', 'Modifier', 'Editar'],
        '和星瞳聊聊': ['Chat with Xingtong', '星瞳とおしゃべり', '和星瞳聊聊', 'Mit Xingtong chatten', 'Discuter avec Xingtong', 'Charla con Xingtong'],
        '點擊下方按鈕開始錄音': ['Tap the button below to start recording', '下のボタンをタップして録音を開始', '点击下方按钮开始录音', 'Tippe unten auf die Schaltfläche, um aufzunehmen', "Appuyez sur le bouton ci-dessous pour enregistrer", 'Toca el botón de abajo para grabar'],
        '點右下方頭像開始說話，再點一次送出。': ['Tap the avatar at the bottom right to talk, then tap again to send.', '右下のアバターをタップして話し、もう一度タップで送信します。', '点右下方头像开始说话，再点一次发送。', 'Tippe unten rechts auf den Avatar, um zu sprechen, und noch einmal zum Senden.', "Touchez l'avatar en bas à droite pour parler, puis touchez-le à nouveau pour envoyer.", 'Toca el avatar de abajo a la derecha para hablar y vuelve a tocarlo para enviar.'],
        '開始錄音': ['Start recording', '録音を開始', '开始录音', 'Aufnahme starten', "Démarrer l'enregistrement", 'Iniciar grabación'],
        '點擊頭像開始錄音': ['Tap the avatar to record', 'アバターをタップして録音', '点击头像开始录音', 'Avatar antippen zum Aufnehmen', "Touchez l'avatar pour enregistrer", 'Toca el avatar para grabar'],
        '停止語音': ['Stop voice', '音声を停止', '停止语音', 'Sprache stoppen', 'Arrêter la voix', 'Detener voz'],
        '重試語音': ['Retry voice', '音声を再試行', '重试语音', 'Sprache wiederholen', 'Réessayer la voix', 'Reintentar voz'],
        '星願 Pro': ['Starwish Pro', 'スターウィッシュ Pro', '星愿 Pro', 'Starwish Pro', 'Starwish Pro', 'Starwish Pro'],
        '免費版': ['Free', '無料版', '免费版', 'Kostenlos', 'Gratuit', 'Gratis'],
        '永久免費': ['Free forever', 'ずっと無料', '永久免费', 'Dauerhaft kostenlos', 'Gratuit à vie', 'Gratis para siempre'],
        '無限任務': ['Unlimited tasks', 'タスク無制限', '无限任务', 'Unbegrenzte Aufgaben', 'Tâches illimitées', 'Tareas ilimitadas'],
        'AI 語音對話每日 3 次': ['3 AI voice chats per day', 'AI 音声チャットは1日3回', 'AI 语音对话每日 3 次', '3 KI-Sprachchats pro Tag', '3 chats vocaux IA par jour', '3 chats de voz con IA al día'],
        '含廣告': ['Includes ads', '広告あり', '含广告', 'Mit Werbung', 'Avec publicités', 'Con anuncios'],
        '看廣告換額度': ['Watch ads for credits', '広告でクレジット獲得', '看广告换额度', 'Werbung für Guthaben', 'Pubs contre crédits', 'Anuncios por créditos'],
        '免費': ['Free', '無料', '免费', 'Kostenlos', 'Gratuit', 'Gratis'],
        '觀看廣告，換取 3 次 AI 語音額度': ['Watch an ad to earn 3 AI voice chats', '広告を見ると AI 音声チャット3回分を獲得', '观看广告，换取 3 次 AI 语音额度', 'Sieh dir eine Anzeige an und erhalte 3 KI-Sprachchats', 'Regardez une pub pour obtenir 3 chats vocaux IA', 'Mira un anuncio para obtener 3 chats de voz con IA'],
        'Pro 訂閱': ['Pro subscription', 'Pro サブスクリプション', 'Pro 订阅', 'Pro-Abo', 'Abonnement Pro', 'Suscripción Pro'],
        '/ 月': ['/ month', '/ 月', '/ 月', '/ Monat', '/ mois', '/ mes'],
        '無廣告': ['No ads', '広告なし', '无广告', 'Keine Werbung', 'Sans publicité', 'Sin anuncios'],
        '更多 AI 語音額度': ['More AI voice quota', 'AI 音声の利用枠が増加', '更多 AI 语音额度', 'Mehr KI-Sprachkontingent', 'Plus de quota vocal IA', 'Más cuota de voz con IA'],
        '多裝置同步': ['Multi-device sync', '複数デバイスで同期', '多设备同步', 'Geräteübergreifende Synchronisierung', 'Synchronisation multi-appareils', 'Sincronización multidispositivo'],
        '此功能開發中，可先預約': ['This feature is in development — sign up in advance', 'この機能は開発中です。先行予約できます', '此功能开发中，可先预约', 'Diese Funktion ist in Entwicklung – jetzt vormerken', 'Cette fonctionnalité est en développement — réservez dès maintenant', 'Esta función está en desarrollo: reserva con antelación'],
        '留下聯絡方式，上線時第一時間通知你。': ['Leave your contact details and we will notify you as soon as it launches.', '連絡先を残していただければ、公開時にいち早くお知らせします。', '留下联系方式，上线时第一时间通知你。', 'Hinterlasse deine Kontaktdaten – wir benachrichtigen dich beim Start sofort.', "Laissez vos coordonnées et nous vous préviendrons dès le lancement.", 'Deja tus datos de contacto y te avisaremos en cuanto esté disponible.'],
        '姓名或暱稱 *': ['Name or nickname *', '名前またはニックネーム *', '姓名或昵称 *', 'Name oder Spitzname *', 'Nom ou pseudo *', 'Nombre o apodo *'],
        'Line（選填）': ['Line (optional)', 'Line（任意）', 'Line（选填）', 'Line (optional)', 'Line (facultatif)', 'Line (opcional)'],
        '預約通知我': ['Notify me', '通知を予約', '预约通知我', 'Benachrichtige mich', 'Me prévenir', 'Avisarme'],
        // ---- JS 動態文字 ----
        '歡迎使用星願清單': ['Welcome to Starwish', 'スターウィッシュへようこそ', '欢迎使用星愿清单', 'Willkommen bei Starwish', 'Bienvenue dans Starwish', 'Bienvenido a Starwish'],
        '點擊核取方塊完成任務': ['Tick the checkbox to complete a task', 'チェックボックスをクリックしてタスクを完了', '点击复选框完成任务', 'Kästchen anklicken, um eine Aufgabe zu erledigen', 'Cochez la case pour terminer une tâche', 'Marca la casilla para completar una tarea'],
        'Inbox 目前是空的，把想法放進來吧。': ['Your inbox is empty — drop your ideas in.', 'インボックスは空です。アイデアを入れましょう。', 'Inbox 目前是空的，把想法放进来吧。', 'Dein Eingang ist leer – wirf deine Ideen hinein.', 'Votre boîte est vide — déposez-y vos idées.', 'Tu bandeja está vacía: echa tus ideas aquí.'],
        '今天沒有任何待辦事項。': ['No tasks for today.', '今日のタスクはありません。', '今天没有任何待办事项。', 'Keine Aufgaben für heute.', "Aucune tâche pour aujourd'hui.", 'No hay tareas para hoy.'],
        '本周沒有任何待辦事項。': ['No tasks for this week.', '今週のタスクはありません。', '本周没有任何待办事项。', 'Keine Aufgaben für diese Woche.', 'Aucune tâche pour cette semaine.', 'No hay tareas para esta semana.'],
        '本月沒有任何待辦事項。': ['No tasks for this month.', '今月のタスクはありません。', '本月没有任何待办事项。', 'Keine Aufgaben für diesen Monat.', 'Aucune tâche pour ce mois.', 'No hay tareas para este mes.'],
        '目前沒有其他待辦事項。': ['No other tasks.', 'その他のタスクはありません。', '目前没有其他待办事项。', 'Keine sonstigen Aufgaben.', 'Aucune autre tâche.', 'No hay otras tareas.'],
        '這個視圖目前是空的。': ['This view is empty.', 'このビューは空です。', '这个视图目前是空的。', 'Diese Ansicht ist leer.', 'Cette vue est vide.', 'Esta vista está vacía.'],
        '「{label}」目前沒有任何待辦事項。': ['No tasks in “{label}”.', '「{label}」にタスクはありません。', '“{label}”目前没有任何待办事项。', 'Keine Aufgaben in „{label}“.', 'Aucune tâche dans « {label} ».', 'No hay tareas en «{label}».'],
        '標記「{s}」為未完成': ['Mark “{s}” as not done', '「{s}」を未完了にする', '标记“{s}”为未完成', '„{s}“ als unerledigt markieren', 'Marquer « {s} » comme non terminée', 'Marcar «{s}» como no completada'],
        '完成「{s}」': ['Complete “{s}”', '「{s}」を完了する', '完成“{s}”', '„{s}“ erledigen', 'Terminer « {s} »', 'Completar «{s}»'],
        '長按拖曳「{s}」調整順序，向右拖曳可縮排為子項目': ['Long-press and drag “{s}” to reorder; drag right to indent as a subtask', '「{s}」を長押ししてドラッグで並べ替え。右へドラッグでサブタスクに', '长按拖动“{s}”调整顺序，向右拖动可缩进为子项目', '„{s}“ gedrückt halten und ziehen zum Sortieren; nach rechts ziehen für Unteraufgabe', 'Appui long et glisser « {s} » pour réordonner ; glisser à droite pour en faire une sous-tâche', 'Mantén pulsado y arrastra «{s}» para reordenar; arrastra a la derecha para convertirla en subtarea'],
        '長按拖曳「{s}」調整順序，向左拖曳可取消縮排': ['Long-press and drag “{s}” to reorder; drag left to remove the indent', '「{s}」を長押ししてドラッグで並べ替え。左へドラッグでインデント解除', '长按拖动“{s}”调整顺序，向左拖动可取消缩进', '„{s}“ gedrückt halten und ziehen zum Sortieren; nach links ziehen, um die Einrückung aufzuheben', 'Appui long et glisser « {s} » pour réordonner ; glisser à gauche pour retirer le retrait', 'Mantén pulsado y arrastra «{s}» para reordenar; arrastra a la izquierda para quitar la sangría'],
        '點擊編輯任務': ['Click to edit task', 'クリックしてタスクを編集', '点击编辑任务', 'Zum Bearbeiten klicken', 'Cliquer pour modifier la tâche', 'Haz clic para editar la tarea'],
        '刪除「{s}」': ['Delete “{s}”', '「{s}」を削除', '删除“{s}”', '„{s}“ löschen', 'Supprimer « {s} »', 'Eliminar «{s}»'],
        '編輯任務：{s}': ['Edit task: {s}', 'タスクを編集：{s}', '编辑任务：{s}', 'Aufgabe bearbeiten: {s}', 'Modifier la tâche : {s}', 'Editar tarea: {s}'],
        '完整編輯 ···': ['Full edit ···', '詳細編集 ···', '完整编辑 ···', 'Vollständig bearbeiten ···', 'Modification complète ···', 'Edición completa ···'],
        '任務已加入「{l}」': ['Task added to “{l}”', 'タスクを「{l}」に追加しました', '任务已加入“{l}”', 'Aufgabe zu „{l}“ hinzugefügt', 'Tâche ajoutée à « {l} »', 'Tarea añadida a «{l}»'],
        '任務已從「{l}」移除': ['Task removed from “{l}”', 'タスクを「{l}」から外しました', '任务已从“{l}”移除', 'Aufgabe aus „{l}“ entfernt', 'Tâche retirée de « {l} »', 'Tarea quitada de «{l}»'],
        '移至「{b}」': ['moved to “{b}”', '「{b}」へ移動', '移至“{b}”', 'nach „{b}“ verschoben', 'déplacée vers « {b} »', 'movida a «{b}»'],
        '加入「{l}」': ['added to “{l}”', '「{l}」に追加', '加入“{l}”', 'zu „{l}“ hinzugefügt', 'ajoutée à « {l} »', 'añadida a «{l}»'],
        '移除「{l}」': ['removed from “{l}”', '「{l}」から削除', '移除“{l}”', 'aus „{l}“ entfernt', 'retirée de « {l} »', 'quitada de «{l}»'],
        '任務已{msgs}': ['Task {msgs}', 'タスク：{msgs}', '任务已{msgs}', 'Aufgabe {msgs}', 'Tâche {msgs}', 'Tarea {msgs}'],
        '、': [', ', '、', '、', ', ', ', ', ', '],
        '{n} 個提醒': ['{n} reminder(s)', 'リマインダー {n} 件', '{n} 个提醒', '{n} Erinnerung(en)', '{n} rappel(s)', '{n} recordatorio(s)'],
        '發現新標籤 {tag}，要加入清單嗎？': ['New label {tag} found. Add it to your list?', '新しいラベル {tag} が見つかりました。リストに追加しますか？', '发现新标签 {tag}，要加入列表吗？', 'Neues Label {tag} gefunden. Zur Liste hinzufügen?', 'Nouvelle étiquette {tag} détectée. L’ajouter à la liste ?', 'Nueva etiqueta {tag}. ¿Añadirla a la lista?'],
        '略過': ['Skip', 'スキップ', '略过', 'Überspringen', 'Ignorer', 'Omitir'],
        '撤銷': ['Undo', '取り消す', '撤销', 'Rückgängig', 'Annuler', 'Deshacer'],
        '刪除標籤「{l}」': ['Delete label “{l}”', 'ラベル「{l}」を削除', '删除标签“{l}”', 'Label „{l}“ löschen', 'Supprimer l’étiquette « {l} »', 'Eliminar etiqueta «{l}»'],
        '確定要刪除標籤「{l}」嗎？此操作無法復原。': ['Delete the label “{l}”? This cannot be undone.', 'ラベル「{l}」を削除しますか？この操作は元に戻せません。', '确定要删除标签“{l}”吗？此操作无法恢复。', 'Label „{l}“ löschen? Das kann nicht rückgängig gemacht werden.', 'Supprimer l’étiquette « {l} » ? Cette action est irréversible.', '¿Eliminar la etiqueta «{l}»? Esta acción no se puede deshacer.'],
        '再次確認：永久刪除標籤「{l}」。要繼續嗎？': ['Confirm again: permanently delete the label “{l}”. Continue?', '再確認：ラベル「{l}」を完全に削除します。続けますか？', '再次确认：永久删除标签“{l}”。要继续吗？', 'Nochmals bestätigen: Label „{l}“ endgültig löschen. Fortfahren?', 'Confirmez à nouveau : supprimer définitivement l’étiquette « {l} ». Continuer ?', 'Confirma de nuevo: eliminar definitivamente la etiqueta «{l}». ¿Continuar?'],
        'API Key 已儲存在本機。': ['API key is saved on this device.', 'API キーはこの端末に保存されています。', 'API Key 已保存在本机。', 'API-Schlüssel ist auf diesem Gerät gespeichert.', 'La clé API est enregistrée sur cet appareil.', 'La clave de API está guardada en este dispositivo.'],
        '請填寫姓名或暱稱。': ['Please enter your name or nickname.', '名前またはニックネームを入力してください。', '请填写姓名或昵称。', 'Bitte Namen oder Spitznamen eingeben.', 'Veuillez saisir votre nom ou pseudo.', 'Introduce tu nombre o apodo.'],
        '請填寫正確的 Email。': ['Please enter a valid email.', '正しいメールアドレスを入力してください。', '请填写正确的 Email。', 'Bitte eine gültige E-Mail eingeben.', 'Veuillez saisir un e-mail valide.', 'Introduce un correo electrónico válido.'],
        '預約功能尚未設定完成。': ['Sign-up is not set up yet.', '予約機能はまだ設定されていません。', '预约功能尚未设置完成。', 'Die Vormerkung ist noch nicht eingerichtet.', 'La réservation n’est pas encore configurée.', 'La reserva aún no está configurada.'],
        '送出中…': ['Sending…', '送信中…', '提交中…', 'Wird gesendet…', 'Envoi…', 'Enviando…'],
        '已送出': ['Sent', '送信しました', '已提交', 'Gesendet', 'Envoyé', 'Enviado'],
        '送出失敗，請稍後再試。': ['Failed to send. Please try again later.', '送信に失敗しました。後でもう一度お試しください。', '提交失败，请稍后再试。', 'Senden fehlgeschlagen. Bitte später erneut versuchen.', 'Échec de l’envoi. Veuillez réessayer plus tard.', 'No se pudo enviar. Inténtalo de nuevo más tarde.'],
        '請先輸入 API Key。': ['Please enter an API key first.', '先に API キーを入力してください。', '请先输入 API Key。', 'Bitte zuerst einen API-Schlüssel eingeben.', 'Veuillez d’abord saisir une clé API.', 'Introduce primero una clave de API.'],
        '已自動儲存在這台裝置。': ['Saved automatically on this device.', 'この端末に自動保存しました。', '已自动保存在这台设备。', 'Automatisch auf diesem Gerät gespeichert.', 'Enregistré automatiquement sur cet appareil.', 'Guardado automáticamente en este dispositivo.'],
        '輸入內容已自動儲存在這台裝置。': ['Your input is saved automatically on this device.', '入力内容はこの端末に自動保存されます。', '输入内容已自动保存在这台设备。', 'Deine Eingabe wird automatisch auf diesem Gerät gespeichert.', 'Votre saisie est enregistrée automatiquement sur cet appareil.', 'Lo que escribes se guarda automáticamente en este dispositivo.'],
        '已清除本機 API Key。': ['Local API key cleared.', 'この端末の API キーを削除しました。', '已清除本机 API Key。', 'Lokaler API-Schlüssel gelöscht.', 'Clé API locale effacée.', 'Clave de API local borrada.'],
        '確定要清除過去的聊天對話嗎？': ['Clear past chat conversations?', '過去のチャットを削除しますか？', '确定要清除过去的聊天对话吗？', 'Frühere Chats löschen?', 'Effacer les conversations passées ?', '¿Borrar las conversaciones anteriores?'],
        '再次確認：這會永久刪除本機儲存的聊天紀錄。要繼續嗎？': ['Confirm again: this permanently deletes the chat history stored on this device. Continue?', '再確認：この端末に保存されたチャット履歴を完全に削除します。続けますか？', '再次确认：这会永久删除本机保存的聊天记录。要继续吗？', 'Nochmals bestätigen: Der auf diesem Gerät gespeicherte Chatverlauf wird endgültig gelöscht. Fortfahren?', 'Confirmez à nouveau : l’historique des chats stocké sur cet appareil sera définitivement supprimé. Continuer ?', 'Confirma de nuevo: se borrará definitivamente el historial de chats de este dispositivo. ¿Continuar?'],
        '已清除過去對話。': ['Past chats cleared.', '過去のチャットを削除しました。', '已清除过去对话。', 'Frühere Chats gelöscht.', 'Anciens chats effacés.', 'Chats anteriores borrados.'],
        '確定要刪除所有待辦事項嗎？': ['Delete all tasks?', 'すべてのタスクを削除しますか？', '确定要删除所有待办事项吗？', 'Alle Aufgaben löschen?', 'Supprimer toutes les tâches ?', '¿Eliminar todas las tareas?'],
        '再次確認：這會永久刪除全部待辦事項。要繼續嗎？': ['Confirm again: this permanently deletes all tasks. Continue?', '再確認：すべてのタスクを完全に削除します。続けますか？', '再次确认：这会永久删除全部待办事项。要继续吗？', 'Nochmals bestätigen: Alle Aufgaben werden endgültig gelöscht. Fortfahren?', 'Confirmez à nouveau : toutes les tâches seront définitivement supprimées. Continuer ?', 'Confirma de nuevo: se eliminarán definitivamente todas las tareas. ¿Continuar?'],
        '已刪除所有待辦事項。': ['All tasks deleted.', 'すべてのタスクを削除しました。', '已删除所有待办事项。', 'Alle Aufgaben gelöscht.', 'Toutes les tâches ont été supprimées.', 'Todas las tareas eliminadas.'],
        '廣告已關閉（下次重新整理後生效）': ['Ads are off (takes effect after the next refresh)', '広告はオフです（次回の再読み込み後に反映）', '广告已关闭（下次刷新后生效）', 'Werbung ist aus (gilt nach dem nächsten Neuladen)', 'Publicités désactivées (effectif au prochain rechargement)', 'Anuncios desactivados (se aplica tras recargar)'],
        '重新開啟廣告': ['Turn ads back on', '広告を再びオンにする', '重新开启广告', 'Werbung wieder einschalten', 'Réactiver les publicités', 'Reactivar anuncios'],
        '廣告已重新開啟，重新整理後生效。': ['Ads turned back on; refresh to apply.', '広告を再びオンにしました。再読み込み後に反映されます。', '广告已重新开启，刷新后生效。', 'Werbung wieder eingeschaltet; nach dem Neuladen aktiv.', 'Publicités réactivées ; rechargez pour appliquer.', 'Anuncios reactivados; recarga para aplicar.'],
        '請輸入管理員密碼以關閉廣告：': ['Enter the admin password to turn off ads:', '広告をオフにするには管理者パスワードを入力してください：', '请输入管理员密码以关闭广告：', 'Admin-Passwort zum Ausschalten der Werbung eingeben:', 'Saisissez le mot de passe administrateur pour désactiver les publicités :', 'Introduce la contraseña de administrador para desactivar los anuncios:'],
        '密碼錯誤，無法關閉廣告。': ['Wrong password — ads were not turned off.', 'パスワードが違うため、広告をオフにできません。', '密码错误，无法关闭广告。', 'Falsches Passwort – Werbung nicht ausgeschaltet.', 'Mot de passe incorrect — les publicités n’ont pas été désactivées.', 'Contraseña incorrecta: no se desactivaron los anuncios.'],
        '廣告已關閉，重新整理後生效。': ['Ads turned off; refresh to apply.', '広告をオフにしました。再読み込み後に反映されます。', '广告已关闭，刷新后生效。', 'Werbung ausgeschaltet; nach dem Neuladen aktiv.', 'Publicités désactivées ; rechargez pour appliquer.', 'Anuncios desactivados; recarga para aplicar.'],
        '請輸入管理員密碼：': ['Enter admin password:', '管理者パスワードを入力してください：', '请输入管理员密码：', 'Admin-Passwort eingeben:', 'Saisissez le mot de passe administrateur :', 'Introduce la contraseña de administrador:'],
        '密碼錯誤，無法開啟管理員模式。': ['Wrong password — admin mode not unlocked.', 'パスワードが違うため、管理者モードを開けません。', '密码错误，无法开启管理员模式。', 'Falsches Passwort – Adminmodus nicht entsperrt.', 'Mot de passe incorrect — mode administrateur non activé.', 'Contraseña incorrecta: modo administrador no activado.'],
        '管理員模式已開啟。': ['Admin mode unlocked.', '管理者モードが開きました。', '管理员模式已开启。', 'Adminmodus entsperrt.', 'Mode administrateur activé.', 'Modo administrador activado.'],
        '3 秒後觸發廣告…': ['Triggering ad in 3 seconds…', '3秒後に広告を表示します…', '3 秒后触发广告…', 'Anzeige in 3 Sekunden…', 'Publicité dans 3 secondes…', 'Anuncio en 3 segundos…'],
        '廣告已觸發。': ['Ad triggered.', '広告を表示しました。', '广告已触发。', 'Anzeige ausgelöst.', 'Publicité déclenchée.', 'Anuncio activado.'],
        '🌟 喜歡星願清單？點此廣告支持開發者': ['🌟 Like Starwish? Tap the ad to support the developer', '🌟 気に入りましたか？広告をクリックして開発者を支援', '🌟 喜欢星愿清单？点此广告支持开发者', '🌟 Starwish gefallen? Klick die Anzeige und unterstütze den Entwickler', '🌟 Vous aimez Starwish ? Cliquez sur la pub pour soutenir', '🌟 ¿Te gusta Starwish? Haz clic en el anuncio para apoyar'],
        '前往': ['Go', '前へ', '前往', 'Los', 'Voir', 'Ir'],
        '已匯出 {n} 筆任務。': ['Exported {n} task(s).', '{n} 件のタスクをエクスポートしました。', '已导出 {n} 条任务。', '{n} Aufgabe(n) exportiert.', '{n} tâche(s) exportée(s).', '{n} tarea(s) exportada(s).'],
        '格式錯誤': ['Invalid format', '形式エラー', '格式错误', 'Ungültiges Format', 'Format invalide', 'Formato no válido'],
        '已匯入 {n} 筆任務。': ['Imported {n} task(s).', '{n} 件のタスクをインポートしました。', '已导入 {n} 条任务。', '{n} Aufgabe(n) importiert.', '{n} tâche(s) importée(s).', '{n} tarea(s) importada(s).'],
        '匯入失敗：格式不正確。': ['Import failed: invalid format.', 'インポート失敗：形式が正しくありません。', '导入失败：格式不正确。', 'Import fehlgeschlagen: ungültiges Format.', 'Échec de l’import : format incorrect.', 'Error al importar: formato incorrecto.'],
        '已匯出 {n} 筆任務 (.ics)。': ['Exported {n} task(s) (.ics).', '{n} 件のタスクをエクスポートしました (.ics)。', '已导出 {n} 条任务 (.ics)。', '{n} Aufgabe(n) exportiert (.ics).', '{n} tâche(s) exportée(s) (.ics).', '{n} tarea(s) exportada(s) (.ics).'],
        '無有效 VTODO 資料': ['No valid VTODO data', '有効な VTODO データがありません', '无有效 VTODO 数据', 'Keine gültigen VTODO-Daten', 'Aucune donnée VTODO valide', 'No hay datos VTODO válidos'],
        '已匯入 {n} 筆任務（附加）。': ['Imported {n} task(s) (appended).', '{n} 件のタスクをインポートしました（追加）。', '已导入 {n} 条任务（追加）。', '{n} Aufgabe(n) importiert (angehängt).', '{n} tâche(s) importée(s) (ajoutées).', '{n} tarea(s) importada(s) (añadidas).'],
        'iCal 匯入失敗：{msg}': ['iCal import failed: {msg}', 'iCal のインポート失敗：{msg}', 'iCal 导入失败：{msg}', 'iCal-Import fehlgeschlagen: {msg}', 'Échec de l’import iCal : {msg}', 'Error al importar iCal: {msg}'],
        '聊天已顯示，但無法儲存到本機。': ['Chat shown, but it could not be saved locally.', 'チャットは表示されましたが、端末に保存できませんでした。', '聊天已显示，但无法保存到本机。', 'Chat angezeigt, konnte aber nicht lokal gespeichert werden.', 'Chat affiché, mais impossible de l’enregistrer localement.', 'Chat mostrado, pero no se pudo guardar localmente.'],
        '無法讀取錄音檔。': ['Could not read the recording.', '録音ファイルを読み込めません。', '无法读取录音文件。', 'Aufnahme konnte nicht gelesen werden.', 'Impossible de lire l’enregistrement.', 'No se pudo leer la grabación.'],
        'Gemini API 請求失敗（{status}）。': ['Gemini API request failed ({status}).', 'Gemini API リクエストに失敗しました（{status}）。', 'Gemini API 请求失败（{status}）。', 'Gemini-API-Anfrage fehlgeschlagen ({status}).', 'Échec de la requête API Gemini ({status}).', 'Falló la solicitud a la API de Gemini ({status}).'],
        '今日免費次數剩餘：{n} 次（共 {max} 次）': ['Free uses left today: {n} (of {max})', '本日の無料回数の残り：{n} 回（全 {max} 回）', '今日免费次数剩余：{n} 次（共 {max} 次）', 'Heute noch {n} kostenlose Nutzungen (von {max})', 'Utilisations gratuites restantes aujourd’hui : {n} (sur {max})', 'Usos gratuitos restantes hoy: {n} (de {max})'],
        '今日免費次數：每天 {max} 次': ['Free uses today: {max} per day', '本日の無料回数：1日 {max} 回', '今日免费次数：每天 {max} 次', 'Kostenlose Nutzungen: {max} pro Tag', 'Utilisations gratuites : {max} par jour', 'Usos gratuitos: {max} al día'],
        '今日免費次數已用完，請在設定中填入自己的 Gemini API Key。': ['Today’s free uses are used up. Enter your own Gemini API key in Settings.', '本日の無料回数を使い切りました。設定で自分の Gemini API キーを入力してください。', '今日免费次数已用完，请在设置中填入自己的 Gemini API Key。', 'Die kostenlosen Nutzungen für heute sind aufgebraucht. Gib in den Einstellungen deinen eigenen Gemini-API-Schlüssel ein.', 'Les utilisations gratuites du jour sont épuisées. Saisissez votre propre clé API Gemini dans les paramètres.', 'Se agotaron los usos gratuitos de hoy. Introduce tu propia clave de API de Gemini en Ajustes.'],
        '代理請求失敗（{status}）。': ['Proxy request failed ({status}).', 'プロキシリクエストに失敗しました（{status}）。', '代理请求失败（{status}）。', 'Proxy-Anfrage fehlgeschlagen ({status}).', 'Échec de la requête proxy ({status}).', 'Falló la solicitud al proxy ({status}).'],
        '請先在設定填入 Gemini API Key。': ['Please enter a Gemini API key in Settings first.', '先に設定で Gemini API キーを入力してください。', '请先在设置填入 Gemini API Key。', 'Bitte zuerst in den Einstellungen einen Gemini-API-Schlüssel eingeben.', 'Veuillez d’abord saisir une clé API Gemini dans les paramètres.', 'Introduce primero una clave de API de Gemini en Ajustes.'],
        '使用者': ['User', 'ユーザー', '用户', 'Nutzer', 'Utilisateur', 'Usuario'],
        'Gemini 沒有回傳文字，請再試一次。': ['Gemini returned no text. Please try again.', 'Gemini がテキストを返しませんでした。もう一度お試しください。', 'Gemini 没有返回文字，请再试一次。', 'Gemini hat keinen Text zurückgegeben. Bitte erneut versuchen.', 'Gemini n’a renvoyé aucun texte. Veuillez réessayer.', 'Gemini no devolvió texto. Inténtalo de nuevo.'],
        'AI 回傳格式無法辨識，請再說一次。': ['The AI reply format was not recognized. Please say it again.', 'AI の返答形式を認識できませんでした。もう一度話してください。', 'AI 返回格式无法识别，请再说一次。', 'Das Antwortformat der KI wurde nicht erkannt. Bitte noch einmal sprechen.', 'Le format de la réponse de l’IA n’est pas reconnu. Veuillez répéter.', 'No se reconoció el formato de la respuesta de la IA. Dilo de nuevo.'],
        'AI 回傳內容不完整，請再說一次。': ['The AI reply was incomplete. Please say it again.', 'AI の返答が不完全でした。もう一度話してください。', 'AI 返回内容不完整，请再说一次。', 'Die Antwort der KI war unvollständig. Bitte noch einmal sprechen.', 'La réponse de l’IA est incomplète. Veuillez répéter.', 'La respuesta de la IA estaba incompleta. Dilo de nuevo.'],
        '我需要更多資訊才能處理這項待辦。': ['I need more information to handle this task.', 'このタスクを処理するには、もう少し情報が必要です。', '我需要更多信息才能处理这项待办。', 'Ich brauche mehr Informationen, um diese Aufgabe zu bearbeiten.', 'J’ai besoin de plus d’informations pour traiter cette tâche.', 'Necesito más información para gestionar esta tarea.'],
        '有一項新增內容不完整，請再告訴我要新增什麼。': ['One new item was incomplete. Please tell me what to add.', '追加内容の一つが不完全です。何を追加するかもう一度教えてください。', '有一项新增内容不完整，请再告诉我要新增什么。', 'Ein neuer Eintrag war unvollständig. Sag mir bitte noch einmal, was hinzugefügt werden soll.', 'Un ajout est incomplet. Dites-moi à nouveau ce qu’il faut ajouter.', 'Una de las tareas nuevas estaba incompleta. Dime de nuevo qué añadir.'],
        '已新增「{t}」。': ['Added “{t}”.', '「{t}」を追加しました。', '已新增“{t}”。', '„{t}“ hinzugefügt.', '« {t} » ajoutée.', 'Añadida «{t}».'],
        '我找不到唯一對應的待辦，請說得更具體一點。': ['I could not find exactly one matching task. Please be more specific.', '一致するタスクを一つに絞れませんでした。もう少し具体的に教えてください。', '我找不到唯一对应的待办，请说得更具体一点。', 'Ich konnte keine eindeutige Aufgabe finden. Bitte etwas genauer.', 'Je n’ai pas trouvé de tâche unique correspondante. Soyez plus précis.', 'No encontré una única tarea coincidente. Sé más específico.'],
        '已刪除「{t}」。': ['Deleted “{t}”.', '「{t}」を削除しました。', '已删除“{t}”。', '„{t}“ gelöscht.', '« {t} » supprimée.', 'Eliminada «{t}».'],
        '我還不確定要改成什麼內容，請再說一次。': ['I am not sure what to change it to. Please say it again.', '何に変更するか分かりません。もう一度話してください。', '我还不确定要改成什么内容，请再说一次。', 'Ich bin nicht sicher, was geändert werden soll. Bitte noch einmal sagen.', 'Je ne sais pas par quoi la remplacer. Veuillez répéter.', 'No estoy seguro de qué cambiar. Dilo otra vez.'],
        '「{t}」目前就是這個內容。': ['“{t}” already says that.', '「{t}」はすでにその内容です。', '“{t}”目前就是这个内容。', '„{t}“ lautet bereits so.', '« {t} » a déjà ce contenu.', '«{t}» ya dice eso.'],
        '已將「{a}」修改為「{b}」。': ['Changed “{a}” to “{b}”.', '「{a}」を「{b}」に変更しました。', '已将“{a}”修改为“{b}”。', '„{a}“ in „{b}“ geändert.', '« {a} » modifiée en « {b} ».', 'Cambiada «{a}» a «{b}».'],
        '請告訴我要搜尋哪個關鍵字。': ['Please tell me which keyword to search for.', '検索するキーワードを教えてください。', '请告诉我要搜索哪个关键字。', 'Sag mir bitte, nach welchem Stichwort ich suchen soll.', 'Dites-moi quel mot-clé rechercher.', 'Dime qué palabra clave buscar.'],
        '搜尋「{q}」的結果：': ['Results for “{q}”:', '「{q}」の検索結果：', '搜索“{q}”的结果：', 'Ergebnisse für „{q}“:', 'Résultats pour « {q} » :', 'Resultados de «{q}»:'],
        '（已完成）': [' (done)', '（完了）', '（已完成）', ' (erledigt)', ' (terminée)', ' (completada)'],
        '沒有找到符合「{q}」的待辦。': ['No tasks match “{q}”.', '「{q}」に一致するタスクは見つかりませんでした。', '没有找到符合“{q}”的待办。', 'Keine Aufgabe passt zu „{q}“.', 'Aucune tâche ne correspond à « {q} ».', 'Ninguna tarea coincide con «{q}».'],
        '我聽到了。': ['I heard you.', '聞こえました。', '我听到了。', 'Ich habe dich gehört.', 'Je vous ai entendu.', 'Te he oído.'],
        '正在準備語音…': ['Preparing voice…', '音声を準備中…', '正在准备语音…', 'Sprache wird vorbereitet…', 'Préparation de la voix…', 'Preparando la voz…'],
        '語音播放完成。': ['Voice playback finished.', '音声の再生が完了しました。', '语音播放完成。', 'Sprachwiedergabe beendet.', 'Lecture vocale terminée.', 'Reproducción de voz terminada.'],
        '正在播放語音…': ['Playing voice…', '音声を再生中…', '正在播放语音…', 'Sprache wird abgespielt…', 'Lecture de la voix…', 'Reproduciendo voz…'],
        '文字已保留；語音生成失敗：{msg}': ['Text kept; voice generation failed: {msg}', 'テキストは保持されました。音声の生成に失敗：{msg}', '文字已保留；语音生成失败：{msg}', 'Text bleibt erhalten; Sprachgenerierung fehlgeschlagen: {msg}', 'Texte conservé ; échec de la génération vocale : {msg}', 'Texto conservado; falló la generación de voz: {msg}'],
        '沒有收到語音資料。': ['No audio data received.', '音声データを受信できませんでした。', '没有收到语音数据。', 'Keine Audiodaten empfangen.', 'Aucune donnée audio reçue.', 'No se recibieron datos de audio.'],
        '正在聆聽並思考…': ['Listening and thinking…', '聞き取って考え中…', '正在聆听并思考…', 'Ich höre zu und denke nach…', 'J’écoute et je réfléchis…', 'Escuchando y pensando…'],
        '文字回覆已送達。': ['Text reply delivered.', 'テキストの返信を受け取りました。', '文字回复已送达。', 'Textantwort zugestellt.', 'Réponse texte reçue.', 'Respuesta de texto entregada.'],
        '發生問題：{msg}': ['Something went wrong: {msg}', '問題が発生しました：{msg}', '发生问题：{msg}', 'Es ist ein Problem aufgetreten: {msg}', 'Un problème est survenu : {msg}', 'Ocurrió un problema: {msg}'],
        '此瀏覽器不支援錄音，或頁面未使用 HTTPS。': ['This browser does not support recording, or the page is not using HTTPS.', 'このブラウザは録音に対応していないか、ページが HTTPS ではありません。', '此浏览器不支持录音，或页面未使用 HTTPS。', 'Dieser Browser unterstützt keine Aufnahme, oder die Seite nutzt kein HTTPS.', 'Ce navigateur ne prend pas en charge l’enregistrement, ou la page n’utilise pas HTTPS.', 'Este navegador no admite grabación o la página no usa HTTPS.'],
        '錄音中，再點頭像送出': ['Recording — tap the avatar to send', '録音中。アバターをタップして送信', '录音中，再点头像发送', 'Aufnahme läuft – Avatar antippen zum Senden', 'Enregistrement — touchez l’avatar pour envoyer', 'Grabando: toca el avatar para enviar'],
        '停止錄音並送出': ['Stop recording and send', '録音を停止して送信', '停止录音并发送', 'Aufnahme beenden und senden', 'Arrêter l’enregistrement et envoyer', 'Detener grabación y enviar'],
        '正在錄音，再點一次即可送出。': ['Recording — tap again to send.', '録音中です。もう一度タップで送信します。', '正在录音，再点一次即可发送。', 'Aufnahme läuft – nochmal tippen zum Senden.', 'Enregistrement en cours — touchez à nouveau pour envoyer.', 'Grabando: vuelve a tocar para enviar.'],
        '需要允許麥克風權限才能錄音。': ['Microphone permission is required to record.', '録音するにはマイクの許可が必要です。', '需要允许麦克风权限才能录音。', 'Zum Aufnehmen wird die Mikrofonberechtigung benötigt.', 'L’autorisation du microphone est nécessaire pour enregistrer.', 'Se necesita permiso de micrófono para grabar.'],
        '無法開始錄音：{msg}': ['Could not start recording: {msg}', '録音を開始できません：{msg}', '无法开始录音：{msg}', 'Aufnahme konnte nicht gestartet werden: {msg}', 'Impossible de démarrer l’enregistrement : {msg}', 'No se pudo iniciar la grabación: {msg}'],
        '已停止語音播放。': ['Voice playback stopped.', '音声の再生を停止しました。', '已停止语音播放。', 'Sprachwiedergabe gestoppt.', 'Lecture vocale arrêtée.', 'Reproducción de voz detenida.'],
        '⚠️ 需要重新授權才能繼續寫入': ['⚠️ Re-authorization needed to keep writing', '⚠️ 書き込みを続けるには再認証が必要です', '⚠️ 需要重新授权才能继续写入', '⚠️ Erneute Autorisierung zum Weiterschreiben nötig', '⚠️ Réautorisation nécessaire pour continuer à écrire', '⚠️ Se necesita reautorizar para seguir escribiendo'],
        '重新授權': ['Re-authorize', '再認証', '重新授权', 'Erneut autorisieren', 'Réautoriser', 'Reautorizar'],
        '取消連結': ['Unlink', 'リンク解除', '取消链接', 'Verknüpfung aufheben', 'Dissocier', 'Desvincular'],
        'JSON 資料': ['JSON data', 'JSON データ', 'JSON 数据', 'JSON-Daten', 'Données JSON', 'Datos JSON'],
        '已啟用本機儲存：{name}': ['Local storage enabled: {name}', 'ローカル保存を有効にしました：{name}', '已启用本机存储：{name}', 'Lokaler Speicher aktiviert: {name}', 'Stockage local activé : {name}', 'Almacenamiento local activado: {name}'],
        '已取消本機儲存，改用瀏覽器暫存。': ['Local storage unlinked; using browser storage instead.', 'ローカル保存を解除し、ブラウザの保存領域を使います。', '已取消本机存储，改用浏览器暂存。', 'Lokaler Speicher getrennt; Browser-Speicher wird verwendet.', 'Stockage local dissocié ; utilisation du stockage du navigateur.', 'Almacenamiento local desvinculado; se usa el del navegador.'],
        '重新授權成功。': ['Re-authorization successful.', '再認証に成功しました。', '重新授权成功。', 'Erneute Autorisierung erfolgreich.', 'Réautorisation réussie.', 'Reautorización correcta.'],
        '已登入': ['Signed in', 'ログイン済み', '已登录', 'Angemeldet', 'Connecté', 'Sesión iniciada'],
        'Google 登入失敗：{msg}': ['Google sign-in failed: {msg}', 'Google ログインに失敗しました：{msg}', 'Google 登录失败：{msg}', 'Google-Anmeldung fehlgeschlagen: {msg}', 'Échec de la connexion Google : {msg}', 'Error al iniciar sesión con Google: {msg}'],
        '確定要登出雲端同步嗎？資料仍保留在本機。': ['Sign out of cloud sync? Your data stays on this device.', 'クラウド同期からログアウトしますか？データはこの端末に残ります。', '确定要登出云端同步吗？数据仍保留在本机。', 'Von der Cloud-Synchronisierung abmelden? Deine Daten bleiben auf diesem Gerät.', 'Se déconnecter de la synchronisation cloud ? Vos données restent sur cet appareil.', '¿Cerrar sesión de la sincronización en la nube? Tus datos permanecen en este dispositivo.'],
        // ---- 個人化標籤預設名稱 ----
        '個人': ['Personal', '個人', '个人', 'Privat', 'Perso', 'Personal'],
        '工作': ['Work', '仕事', '工作', 'Arbeit', 'Travail', 'Trabajo'],
        '學習': ['Study', '学習', '学习', 'Lernen', 'Études', 'Estudio'],
        '健康': ['Health', '健康', '健康', 'Gesundheit', 'Santé', 'Salud'],
        '家庭': ['Family', '家族', '家庭', 'Familie', 'Famille', 'Familia'],
        '朋友': ['Friends', '友達', '朋友', 'Freunde', 'Amis', 'Amigos'],
        '點子': ['Ideas', 'アイデア', '点子', 'Ideen', 'Idées', 'Ideas'],
    };

    const STRINGS = {};
    ORDER.forEach(code => { STRINGS[code] = {}; });
    Object.keys(TABLE).forEach(key => {
        ORDER.forEach((code, i) => { STRINGS[code][key] = TABLE[key][i]; });
    });

    function normalize(code) {
        if (!code) return null;
        const c = String(code).replace('_', '-');
        const lower = c.toLowerCase();
        if (lower.startsWith('zh')) {
            if (/(tw|hk|mo|hant)/.test(lower)) return 'zh-TW';
            if (/(cn|sg|hans)/.test(lower)) return 'zh-CN';
            return 'zh-TW';
        }
        const base = lower.split('-')[0];
        return LANGS.some(l => l.code === base) ? base : null;
    }

    function detectLang() {
        const list = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language];
        for (const code of list) {
            const found = normalize(code);
            if (found) return found;
        }
        return 'en';
    }

    function getLang() {
        const saved = localStorage.getItem(STORAGE);
        return LANGS.some(l => l.code === saved) ? saved : detectLang();
    }

    let current = getLang();

    function tr(key) {
        if (current === 'zh-TW') return key;
        return (STRINGS[current] && STRINGS[current][key]) || key;
    }

    function t(key, params) {
        let text = tr(key);
        if (params) text = text.replace(/\{(\w+)\}/g, (m, name) => (name in params ? params[name] : m));
        return text;
    }

    // --- DOM 掃描翻譯 ---
    const origText = new WeakMap();
    const origAttr = new WeakMap();
    const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
    const HAS_KEY = key => Object.prototype.hasOwnProperty.call(TABLE, key);

    function translateText(orig) {
        const m = orig.match(/^(\s*)([\s\S]*?)(\s*)$/);
        const core = m[2];
        if (!core) return orig;
        if (HAS_KEY(core)) return m[1] + tr(core) + m[3];
        const p = core.match(/^(\S{1,2}\s+)([\s\S]+)$/);
        if (p && HAS_KEY(p[2])) return m[1] + p[1] + tr(p[2]) + m[3];
        return orig;
    }

    function isKeyText(s) {
        const core = s.trim();
        if (!core) return false;
        if (HAS_KEY(core)) return true;
        const p = core.match(/^(\S{1,2}\s+)([\s\S]+)$/);
        return !!(p && HAS_KEY(p[2]));
    }

    function applyI18n(root) {
        root = root || document.body;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
                const parent = node.parentElement;
                if (!parent || parent.closest('script,style,textarea,[data-no-i18n]')) return NodeFilter.FILTER_REJECT;
                return NodeFilter.FILTER_ACCEPT;
            }
        });
        const nodes = [];
        while (walker.nextNode()) nodes.push(walker.currentNode);
        nodes.forEach(node => {
            let orig = origText.get(node);
            if (orig === undefined) {
                if (!isKeyText(node.nodeValue)) return;
                orig = node.nodeValue;
                origText.set(node, orig);
            }
            const next = translateText(orig);
            if (node.nodeValue !== next) node.nodeValue = next;
        });
        root.querySelectorAll('[placeholder],[aria-label],[title],[alt]').forEach(el => {
            if (el.closest('[data-no-i18n]')) return;
            let saved = origAttr.get(el);
            ATTRS.forEach(attr => {
                if (!el.hasAttribute(attr)) return;
                saved = saved || {};
                if (!(attr in saved)) {
                    if (!HAS_KEY(el.getAttribute(attr))) return;
                    saved[attr] = el.getAttribute(attr);
                }
                el.setAttribute(attr, tr(saved[attr]));
            });
            if (saved) origAttr.set(el, saved);
        });
        document.documentElement.lang = current;
        const label = typeof BRANCH_LABEL !== 'undefined' ? BRANCH_LABEL : '';
        document.title = (tr('星願清單') + ' ' + label).trim();
    }

    function setLang(code) {
        if (!LANGS.some(l => l.code === code)) return;
        current = code;
        localStorage.setItem(STORAGE, code);
        applyI18n();
        if (typeof window.onLangChange === 'function') window.onLangChange(code);
    }

    window.I18N = {
        LANGS, LANG_EN_NAMES, detectLang, getLang, setLang, applyI18n,
        isChosen: () => localStorage.getItem(CHOSEN) === '1',
        markChosen: () => localStorage.setItem(CHOSEN, '1'),
    };
    window.t = t;
    window.getLang = getLang;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => applyI18n());
    else applyI18n();
})();
