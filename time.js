// === 時間紀錄頁：計時、時間軸、明細、統計 ===
// 資料存在 users/{uid}/timeEntries（見 data.js），計時中的紀錄 end 為 null，所以在另一台裝置也能停止。
// 時長 = (end 或 暫停起點 或 現在) - start - pausedMs。
// 自訂或改過的類別存在 users/{uid}/timeCategories；內建類別不用寫進雲端。
(function () {
    // 欄位順序：en, ja, zh-CN, de, fr, es, ko, pt, ru, id, vi, it
    const LANG_ORDER = ['en', 'ja', 'zh-CN', 'de', 'fr', 'es', 'ko', 'pt', 'ru', 'id', 'vi', 'it'];
    const TEXT = {
        '時間': 'Time|時間|时间|Zeit|Temps|Tiempo|시간|Tempo|Время|Waktu|Thời gian|Tempo',
        '計時': 'Timer|計測|计时|Timer|Chrono|Cronómetro|타이머|Cronômetro|Таймер|Timer|Bấm giờ|Timer',
        '時間軸': 'Timeline|タイムライン|时间轴|Zeitleiste|Chronologie|Cronología|타임라인|Linha do tempo|Хронология|Linimasa|Dòng thời gian|Cronologia',
        '明細': 'Entries|明細|明细|Einträge|Détails|Registros|내역|Registros|Записи|Rincian|Chi tiết|Voci',
        '統計': 'Stats|統計|统计|Statistik|Statistiques|Estadísticas|통계|Estatísticas|Статистика|Statistik|Thống kê|Statistiche',
        '工作': 'Work|仕事|工作|Arbeit|Travail|Trabajo|업무|Trabalho|Работа|Kerja|Công việc|Lavoro',
        '學習': 'Study|学習|学习|Lernen|Études|Estudio|학습|Estudo|Учёба|Belajar|Học tập|Studio',
        '娛樂': 'Fun|娯楽|娱乐|Freizeit|Loisirs|Ocio|오락|Lazer|Отдых и игры|Hiburan|Giải trí|Svago',
        '吃飯': 'Meals|食事|吃饭|Essen|Repas|Comida|식사|Refeição|Еда|Makan|Ăn uống|Pasti',
        '通勤': 'Commute|通勤|通勤|Pendeln|Trajet|Trayecto|출퇴근|Deslocamento|Дорога|Perjalanan|Đi lại|Spostamenti',
        '睡覺': 'Sleep|睡眠|睡觉|Schlaf|Sommeil|Sueño|수면|Sono|Сон|Tidur|Ngủ|Sonno',
        '運動': 'Exercise|運動|运动|Sport|Sport|Ejercicio|운동|Exercício|Спорт|Olahraga|Thể thao|Sport',
        '休息': 'Rest|休憩|休息|Pause|Repos|Descanso|휴식|Descanso|Перерыв|Istirahat|Nghỉ ngơi|Riposo',
        '任務': 'Task|タスク|任务|Aufgabe|Tâche|Tarea|할 일|Tarefa|Задача|Tugas|Nhiệm vụ|Attività',
        '廁所': 'Restroom|トイレ|厕所|Toilette|Toilettes|Baño|화장실|Banheiro|Туалет|Toilet|Vệ sinh|Bagno',
        '散步': 'Walk|散歩|散步|Spaziergang|Marche|Paseo|산책|Caminhada|Прогулка|Jalan kaki|Đi dạo|Passeggiata',
        '其他': 'Other|その他|其他|Sonstiges|Autre|Otros|기타|Outros|Другое|Lainnya|Khác|Altro',
        '目前沒有進行中的計時': 'No timer running|計測中の活動はありません|目前没有进行中的计时|Kein Timer läuft|Aucun chrono en cours|No hay cronómetro activo|진행 중인 타이머 없음|Nenhum cronômetro ativo|Таймер не запущен|Tidak ada timer berjalan|Không có bộ đếm nào|Nessun timer attivo',
        '點選類別開始計時': 'Tap a category to start|カテゴリを押して開始|点选类别开始计时|Kategorie antippen zum Starten|Touchez une catégorie pour démarrer|Toca una categoría para empezar|카테고리를 눌러 시작|Toque numa categoria para começar|Нажмите категорию, чтобы начать|Ketuk kategori untuk mulai|Chạm vào danh mục để bắt đầu|Tocca una categoria per iniziare',
        '記錄中': 'Recording|記録中|记录中|Läuft|En cours|Registrando|기록 중|Registrando|Идёт запись|Merekam|Đang ghi|In corso',
        '已暫停': 'Paused|一時停止中|已暂停|Pausiert|En pause|En pausa|일시정지|Pausado|Пауза|Dijeda|Đã tạm dừng|In pausa',
        '暫停': 'Pause|一時停止|暂停|Pause|Pause|Pausar|일시정지|Pausar|Пауза|Jeda|Tạm dừng|Pausa',
        '繼續': 'Resume|再開|继续|Weiter|Reprendre|Reanudar|계속|Retomar|Продолжить|Lanjutkan|Tiếp tục|Riprendi',
        '停止並儲存': 'Stop and save|停止して保存|停止并保存|Stoppen und speichern|Arrêter et enregistrer|Detener y guardar|정지하고 저장|Parar e salvar|Стоп и сохранить|Berhenti & simpan|Dừng và lưu|Ferma e salva',
        '備註': 'Note|メモ|备注|Notiz|Note|Nota|메모|Nota|Заметка|Catatan|Ghi chú|Nota',
        '開始計時': 'Start timer|計測開始|开始计时|Timer starten|Démarrer le chrono|Iniciar cronómetro|타이머 시작|Iniciar cronômetro|Запустить таймер|Mulai timer|Bắt đầu bấm giờ|Avvia timer',
        '停止計時': 'Stop timer|計測停止|停止计时|Timer stoppen|Arrêter le chrono|Detener cronómetro|타이머 정지|Parar cronômetro|Остановить таймер|Hentikan timer|Dừng bấm giờ|Ferma timer',
        '這件事完成了嗎？': 'Is this task done?|このタスクは完了しましたか？|这件事完成了吗？|Ist diese Aufgabe erledigt?|Cette tâche est-elle terminée ?|¿Terminaste esta tarea?|이 일을 끝냈나요?|Essa tarefa foi concluída?|Задача выполнена?|Apakah tugas ini selesai?|Việc này xong chưa?|Questa attività è finita?',
        '完成了': 'Done|完了|完成了|Erledigt|Terminée|Terminada|완료|Concluída|Выполнена|Selesai|Xong rồi|Finita',
        '還沒': 'Not yet|まだ|还没|Noch nicht|Pas encore|Todavía no|아직|Ainda não|Ещё нет|Belum|Chưa|Non ancora',
        '類別': 'Category|カテゴリ|类别|Kategorie|Catégorie|Categoría|카테고리|Categoria|Категория|Kategori|Danh mục|Categoria',
        '待辦（選填）': 'Task (optional)|タスク（任意）|待办（选填）|Aufgabe (optional)|Tâche (facultatif)|Tarea (opcional)|할 일 (선택)|Tarefa (opcional)|Задача (необязательно)|Tugas (opsional)|Việc cần làm (tùy chọn)|Attività (facoltativa)',
        '不綁定': 'None|なし|不绑定|Keine|Aucune|Ninguna|없음|Nenhuma|Нет|Tidak ada|Không gắn|Nessuna',
        '開始': 'Start|開始|开始|Beginn|Début|Inicio|시작|Início|Начало|Mulai|Bắt đầu|Inizio',
        '結束': 'End|終了|结束|Ende|Fin|Fin|종료|Fim|Конец|Selesai|Kết thúc|Fine',
        '補登時段': 'Add past time|時間を追加|补登时段|Zeit nachtragen|Ajouter une période|Añadir tiempo pasado|지난 시간 추가|Adicionar período|Добавить время|Tambah waktu lampau|Thêm thời gian đã qua|Aggiungi periodo',
        '編輯紀錄': 'Edit entry|記録を編集|编辑记录|Eintrag bearbeiten|Modifier l’entrée|Editar registro|기록 편집|Editar registro|Изменить запись|Edit catatan|Sửa bản ghi|Modifica voce',
        '儲存': 'Save|保存|保存|Speichern|Enregistrer|Guardar|저장|Salvar|Сохранить|Simpan|Lưu|Salva',
        '刪除': 'Delete|削除|删除|Löschen|Supprimer|Eliminar|삭제|Excluir|Удалить|Hapus|Xóa|Elimina',
        '取消': 'Cancel|キャンセル|取消|Abbrechen|Annuler|Cancelar|취소|Cancelar|Отмена|Batal|Hủy|Annulla',
        '結束時間必須晚於開始時間': 'End must be after start|終了は開始より後にしてください|结束时间必须晚于开始时间|Ende muss nach dem Beginn liegen|La fin doit suivre le début|El fin debe ser posterior al inicio|종료는 시작보다 늦어야 합니다|O fim deve ser depois do início|Конец должен быть позже начала|Waktu selesai harus setelah mulai|Giờ kết thúc phải sau giờ bắt đầu|La fine deve seguire l’inizio',
        '和其他紀錄重疊，要覆蓋重疊的部分嗎？': 'This overlaps other entries. Overwrite the overlapping part?|他の記録と重なっています。重なる部分を上書きしますか？|和其他记录重叠，要覆盖重叠的部分吗？|Überschneidet sich mit anderen Einträgen. Überschneidung überschreiben?|Chevauche d’autres entrées. Écraser la partie commune ?|Se solapa con otros registros. ¿Sobrescribir esa parte?|다른 기록과 겹칩니다. 겹치는 부분을 덮어쓸까요?|Sobrepõe outros registros. Substituir a parte sobreposta?|Пересекается с другими записями. Перезаписать пересечение?|Tumpang tindih dengan catatan lain. Timpa bagian itu?|Trùng với bản ghi khác. Ghi đè phần trùng?|Si sovrappone ad altre voci. Sovrascrivere la parte comune?',
        '和正在計時的紀錄重疊，請先停止計時。': 'This overlaps the running timer. Stop it first.|計測中の記録と重なります。先に停止してください。|和正在计时的记录重叠，请先停止计时。|Überschneidet den laufenden Timer. Bitte zuerst stoppen.|Chevauche le chrono en cours. Arrêtez-le d’abord.|Se solapa con el cronómetro activo. Deténlo primero.|진행 중인 타이머와 겹칩니다. 먼저 정지하세요.|Sobrepõe o cronômetro ativo. Pare-o primeiro.|Пересекается с таймером. Сначала остановите его.|Tumpang tindih dengan timer berjalan. Hentikan dulu.|Trùng với bộ đếm đang chạy. Hãy dừng trước.|Si sovrappone al timer attivo. Fermalo prima.',
        '確定刪除這筆紀錄？': 'Delete this entry?|この記録を削除しますか？|确定删除这笔记录？|Diesen Eintrag löschen?|Supprimer cette entrée ?|¿Eliminar este registro?|이 기록을 삭제할까요?|Excluir este registro?|Удалить эту запись?|Hapus catatan ini?|Xóa bản ghi này?|Eliminare questa voce?',
        '儲存失敗，請稍後再試。': 'Could not save. Try again later.|保存できませんでした。後でもう一度お試しください。|保存失败，请稍后再试。|Speichern fehlgeschlagen. Später erneut versuchen.|Échec de l’enregistrement. Réessayez plus tard.|No se pudo guardar. Inténtalo más tarde.|저장하지 못했습니다. 나중에 다시 시도하세요.|Falha ao salvar. Tente mais tarde.|Не удалось сохранить. Повторите позже.|Gagal menyimpan. Coba lagi nanti.|Lưu không được. Thử lại sau.|Salvataggio non riuscito. Riprova più tardi.',
        '搜尋類別、備註或待辦': 'Search category, note or task|カテゴリ・メモ・タスクを検索|搜索类别、备注或待办|Kategorie, Notiz oder Aufgabe suchen|Chercher catégorie, note ou tâche|Buscar categoría, nota o tarea|카테고리, 메모, 할 일 검색|Buscar categoria, nota ou tarefa|Поиск по категории, заметке, задаче|Cari kategori, catatan, tugas|Tìm danh mục, ghi chú, việc|Cerca categoria, nota o attività',
        '這天還沒有紀錄': 'No entries for this day|この日の記録はありません|这天还没有记录|Keine Einträge an diesem Tag|Aucune entrée ce jour-là|No hay registros este día|이 날의 기록이 없습니다|Nenhum registro neste dia|За этот день записей нет|Belum ada catatan hari ini|Ngày này chưa có bản ghi|Nessuna voce in questo giorno',
        '這段期間沒有紀錄': 'No entries in this period|この期間の記録はありません|这段期间没有记录|Keine Einträge in diesem Zeitraum|Aucune entrée sur cette période|No hay registros en este periodo|이 기간의 기록이 없습니다|Nenhum registro neste período|За этот период записей нет|Tidak ada catatan pada periode ini|Không có bản ghi trong khoảng này|Nessuna voce in questo periodo',
        '日': 'Day|日|日|Tag|Jour|Día|일|Dia|День|Hari|Ngày|Giorno',
        '週': 'Week|週|周|Woche|Semaine|Semana|주|Semana|Неделя|Minggu|Tuần|Settimana',
        '月': '30 days|30日|30天|30 Tage|30 jours|30 días|30일|30 dias|30 дней|30 hari|30 ngày|30 giorni',
        '各待辦累計時間': 'Total time per task|タスクごとの累計時間|各待办累计时间|Gesamtzeit je Aufgabe|Temps total par tâche|Tiempo total por tarea|할 일별 누적 시간|Tempo total por tarefa|Всего по задачам|Total waktu per tugas|Tổng thời gian mỗi việc|Tempo totale per attività',
        '預估（分）': 'Estimate (min)|見積（分）|预估（分）|Schätzung (Min.)|Estimation (min)|Estimado (min)|예상(분)|Estimativa (min)|Оценка (мин)|Perkiraan (mnt)|Ước tính (phút)|Stima (min)',
        '{h} 小時 {m} 分': '{h}h {m}m|{h}時間{m}分|{h} 小时 {m} 分|{h} Std. {m} Min.|{h} h {m} min|{h} h {m} min|{h}시간 {m}분|{h}h {m}min|{h} ч {m} мин|{h}j {m}m|{h} giờ {m} phút|{h}h {m}min',
        '{m} 分': '{m}m|{m}分|{m} 分|{m} Min.|{m} min|{m} min|{m}분|{m}min|{m} мин|{m}m|{m} phút|{m}min',
        '管理類別': 'Edit categories|カテゴリを編集|管理类别|Kategorien bearbeiten|Gérer les catégories|Editar categorías|카테고리 편집|Editar categorias|Категории|Kelola kategori|Sửa danh mục|Gestisci categorie',
        '完成編輯': 'Finish editing|編集を終了|完成编辑|Fertig|Terminer|Listo|편집 완료|Concluir|Готово|Selesai mengedit|Xong|Fine',
        '新增類別': 'New category|カテゴリを追加|新增类别|Neue Kategorie|Nouvelle catégorie|Nueva categoría|카테고리 추가|Nova categoria|Новая категория|Kategori baru|Thêm danh mục|Nuova categoria',
        '名稱': 'Name|名前|名称|Name|Nom|Nombre|이름|Nome|Название|Nama|Tên|Nome',
        '請輸入類別名稱': 'Enter a category name|カテゴリ名を入力してください|请输入类别名称|Bitte Namen eingeben|Saisissez un nom|Escribe un nombre|이름을 입력하세요|Digite um nome|Введите название|Masukkan nama kategori|Nhập tên danh mục|Inserisci un nome',
        '顏色': 'Color|色|颜色|Farbe|Couleur|Color|색상|Cor|Цвет|Warna|Màu|Colore',
        '圖示': 'Icon|アイコン|图标|Symbol|Icône|Icono|아이콘|Ícone|Значок|Ikon|Biểu tượng|Icona',
        '匯入霧境時光紀錄': 'Import from time_logger|霧境時光の記録を取り込む|导入雾境时光记录|Aus time_logger importieren|Importer depuis time_logger|Importar de time_logger|time_logger에서 가져오기|Importar do time_logger|Импорт из time_logger|Impor dari time_logger|Nhập từ time_logger|Importa da time_logger',
        '要匯入 {n} 筆舊紀錄嗎？請注意裡面可能有 time_logger 的範例紀錄。': 'Import {n} old entries? Note that they may include time_logger sample data.|{n}件の記録を取り込みますか？time_loggerのサンプルが含まれる場合があります。|要导入 {n} 笔旧记录吗？请注意里面可能有 time_logger 的示例记录。|{n} alte Einträge importieren? Sie können Beispieldaten enthalten.|Importer {n} anciennes entrées ? Elles peuvent contenir des exemples.|¿Importar {n} registros antiguos? Pueden incluir datos de ejemplo.|기록 {n}개를 가져올까요? 샘플 데이터가 포함될 수 있습니다.|Importar {n} registros antigos? Podem incluir dados de exemplo.|Импортировать {n} записей? Там могут быть примеры.|Impor {n} catatan lama? Mungkin ada data contoh.|Nhập {n} bản ghi cũ? Có thể có dữ liệu mẫu.|Importare {n} vecchie voci? Potrebbero includere dati di esempio.',
        '已匯入 {n} 筆紀錄。': 'Imported {n} entries.|{n}件を取り込みました。|已导入 {n} 笔记录。|{n} Einträge importiert.|{n} entrées importées.|{n} registros importados.|기록 {n}개를 가져왔습니다.|{n} registros importados.|Импортировано записей: {n}.|{n} catatan diimpor.|Đã nhập {n} bản ghi.|{n} voci importate.',
        '沒有可匯入的紀錄。': 'Nothing to import.|取り込む記録はありません。|没有可导入的记录。|Nichts zu importieren.|Rien à importer.|No hay nada que importar.|가져올 기록이 없습니다.|Nada para importar.|Нечего импортировать.|Tidak ada yang bisa diimpor.|Không có gì để nhập.|Niente da importare.',
    };
    function tx(key, params) {
        const i = LANG_ORDER.indexOf(window.getLang?.());
        let text = (i >= 0 && TEXT[key]?.split('|')[i]) || key;
        Object.entries(params || {}).forEach(([name, value]) => { text = text.replace(`{${name}}`, value); });
        return text;
    }

    const MIN = 60000;
    const HOUR_PX = 48;
    const COLORS = ['#E8B07A', '#9DB8E8', '#C3A6F0', '#F08A7C', '#E58FB3', '#8E8BD9', '#6FD0C2', '#F2D58A', '#F4A261', '#A9B2C3', '#8FC9E8', '#9BD68F'];
    const ICONS = ['💼', '📚', '🎮', '🍽️', '🚌', '🌙', '🏃', '☕', '✅', '🚽', '🚶', '✨', '💻', '🎨', '🎵', '🛒', '🧹', '💖'];
    // [id, 名稱, 圖示, 顏色]；id 與 time_logger 相同，匯入舊紀錄時可以直接對應
    const DEFAULTS = [['work', '工作', 0, 0], ['study', '學習', 1, 1], ['fun', '娛樂', 2, 2], ['eat', '吃飯', 3, 3], ['commute', '通勤', 4, 4],
        ['sleep', '睡覺', 5, 5], ['sport', '運動', 6, 6], ['rest', '休息', 7, 7], ['task', '任務', 8, 8], ['toilet', '廁所', 9, 10], ['walk', '散步', 10, 11], ['other', '其他', 11, 9]];

    let entries = [];
    let customCats = [];
    let watching = [];
    let open = false;
    let tab = 'timer';
    let day = startOfDay(Date.now());
    let range = 'week';
    let query = '';
    let editingCats = false;

    // --- 小工具 ---
    function el(tag, props, ...children) {
        const node = document.createElement(tag);
        Object.entries(props || {}).forEach(([key, value]) => {
            if (key === 'style') node.style.cssText = value;
            else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
            else if (key in node) node[key] = value;
            else node.setAttribute(key, value);
        });
        node.append(...children.flat().filter(child => child != null && child !== false));
        return node;
    }
    const button = (className, label, onclick, props) => el('button', { type: 'button', className, onclick, ...props }, label);
    const pad = n => String(n).padStart(2, '0');
    function startOfDay(t) { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
    function addDays(t, n) { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); }
    const clock = t => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
    const stopwatch = ms => { const s = Math.floor(ms / 1000); return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`; };
    function duration(ms) {
        const m = Math.round(ms / MIN);
        return m < 60 ? tx('{m} 分', { m }) : tx('{h} 小時 {m} 分', { h: Math.floor(m / 60), m: m % 60 });
    }
    const localInput = t => new Date(t - new Date(t).getTimezoneOffset() * MIN).toISOString().slice(0, 16);
    const iso = t => new Date(t).toISOString();
    const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const sound = name => { try { sfx[name](); } catch {} };

    function toast(message) {
        const node = el('div', { className: 'simple-toast' }, message);
        document.body.append(node);
        setTimeout(() => node.remove(), 2600);
    }

    // --- 資料 ---
    const startMs = e => Date.parse(e.start);
    const endMs = (e, now = Date.now()) => Date.parse(e.end || e.pausedAt || '') || now;
    const spent = (e, now = Date.now()) => Math.max(0, endMs(e, now) - startMs(e) - (e.pausedMs || 0));
    // 落在某段時間內的時長；暫停的時間平均分攤
    function spentWithin(e, from, to) {
        const s = startMs(e), f = endMs(e);
        const overlap = Math.min(f, to) - Math.max(s, from);
        return overlap > 0 ? spent(e) * overlap / Math.max(1, f - s) : 0;
    }
    const active = () => entries.filter(e => !e.end).sort((a, b) => startMs(b) - startMs(a))[0] || null;
    const inDay = (d = day) => entries.filter(e => endMs(e) > d && startMs(e) < addDays(d, 1)).sort((a, b) => startMs(a) - startMs(b));
    const todoOf = id => (id == null ? null : todos.find(item => String(item.id) === String(id)) || null);
    const todoTotal = id => entries.reduce((sum, e) => (String(e.todoId) === String(id) ? sum + spent(e) : sum), 0);

    function categories(includeHidden) {
        const all = new Map(DEFAULTS.map(([id, name, icon, color], order) =>
            [id, { id, name: tx(name), icon: ICONS[icon], color: COLORS[color], order, builtin: true }]));
        customCats.forEach(c => {
            const base = all.get(c.id);
            all.set(c.id, {
                id: c.id, name: c.name || base?.name || tx('其他'), icon: c.icon || base?.icon || '✨', color: c.color || base?.color || COLORS[9],
                order: c.order ?? base?.order ?? Date.parse(c.created), hidden: c.hidden, builtin: !!base,
            });
        });
        return [...all.values()].filter(c => includeHidden || !c.hidden).sort((a, b) => a.order - b.order);
    }
    const category = id => categories(true).find(c => c.id === id) || { id, name: tx('其他'), icon: '✨', color: COLORS[9] };

    // 不等伺服器回覆：離線時 Promise 要連上線才完成，畫面由 watch 更新
    function run(action) {
        try { action().catch(fail); } catch (error) { fail(error); }
    }
    function fail(error) { console.warn('[time]', error); toast(tx('儲存失敗，請稍後再試。')); }
    const save = entry => run(() => window.StarwishData.save('timeEntries', entry));
    const saveAll = list => run(() => window.StarwishData.saveAll('timeEntries', list));
    const remove = id => run(() => window.StarwishData.remove('timeEntries', id));

    // --- 計時 ---
    // 結束一筆計時中的紀錄；暫停中的就停在暫停的時間點
    const stopped = e => ({ id: e.id, end: e.pausedAt || iso(Date.now()), pausedAt: null });

    function start(categoryId, todoId = null) {
        const running = entries.filter(e => !e.end);
        const now = iso(Date.now());
        const entry = { id: newId(), created: now, todoId, category: categoryId, start: now, end: null, pausedAt: null, pausedMs: 0, note: '' };
        saveAll([...running.map(stopped), entry]);
        sound('timerStart');
    }

    function togglePause() {
        const e = active();
        if (!e) return;
        if (e.pausedAt) save({ id: e.id, pausedAt: null, pausedMs: e.pausedMs + Math.max(0, Date.now() - Date.parse(e.pausedAt)) });
        else save({ id: e.id, pausedAt: iso(Date.now()) });
        sound(e.pausedAt ? 'timerStart' : 'timerPause');
    }

    function stop() {
        const e = active();
        if (!e) return;
        saveAll(entries.filter(item => !item.end).map(stopped));
        sound('timerStop');
        const todo = todoOf(e.todoId);
        if (todo && !todo.completed) askCompleted(todo);
    }

    function askCompleted(todo) {
        const dialog = sheet(tx('這件事完成了嗎？'), el('p', { className: 'tt-sheet-todo' }, todo.summary),
            el('div', { className: 'dialog-actions' },
                button('secondary-button', tx('還沒'), () => dialog.close()),
                button('primary-button', tx('完成了'), () => {
                    dialog.close();
                    if (!todoOf(todo.id)?.completed) { sound('complete'); toggleTodo(todo.id); }
                })));
    }

    // --- 對話框 ---
    function sheet(title, ...content) {
        document.querySelectorAll('.tt-sheet').forEach(d => d.close());
        const dialog = el('dialog', { className: 'app-dialog tt-sheet' });
        dialog.append(el('div', { className: 'dialog-top' }, el('h2', {}, title),
            button('dialog-close', '×', () => dialog.close())), el('div', { className: 'tt-sheet-body' }, ...content));
        dialog.addEventListener('close', () => dialog.remove());
        document.body.append(dialog);
        dialog.showModal();
        return dialog;
    }
    const field = (label, control) => el('label', { className: 'tt-field' }, el('span', {}, label), control);

    function entrySheet(entry) {
        const isNew = !entry;
        let draft = entry;
        if (isNew) {
            const end = Math.min(Date.now(), addDays(day, 1) - MIN);
            const last = inDay().filter(e => e.end && endMs(e) <= end).pop();
            draft = { category: 'work', todoId: null, start: iso(last ? endMs(last) : end - 60 * MIN), end: iso(end), note: '', pausedMs: 0 };
        }
        const cats = categories();
        if (!cats.some(c => c.id === draft.category)) cats.push(category(draft.category));
        const catSelect = el('select', { className: 'tt-input' }, cats.map(c => el('option', { value: c.id }, `${c.icon} ${c.name}`)));
        catSelect.value = draft.category;
        const todoSelect = el('select', { className: 'tt-input' }, el('option', { value: '' }, tx('不綁定')),
            todos.filter(item => item.summary.trim() && (!item.completed || String(item.id) === String(draft.todoId)))
                .map(item => el('option', { value: String(item.id) }, item.summary)));
        todoSelect.value = todoOf(draft.todoId) ? String(draft.todoId) : '';
        const from = el('input', { type: 'datetime-local', className: 'tt-input', value: localInput(startMs(draft)) });
        const to = el('input', { type: 'datetime-local', className: 'tt-input', value: localInput(endMs(draft)) });
        const note = el('textarea', { className: 'tt-input', rows: 3, value: draft.note || '' });

        const submit = () => {
            // 沒改過時間就保留原本的秒數
            const read = (input, original) => (input.value === localInput(original) ? original : new Date(input.value).getTime());
            const s = read(from, startMs(draft)), f = read(to, endMs(draft));
            if (!(f > s)) { toast(tx('結束時間必須晚於開始時間')); return; }
            const running = active();
            if (running && f > startMs(running)) { toast(tx('和正在計時的紀錄重疊，請先停止計時。')); return; }
            const others = entries.filter(e => e.end && e.id !== draft.id && startMs(e) < f && endMs(e) > s);
            if (others.length && !window.confirm(tx('和其他紀錄重疊，要覆蓋重疊的部分嗎？'))) return;
            others.forEach(o => trim(o, s, f));
            save({
                id: draft.id || newId(), ...(isNew ? { created: iso(Date.now()) } : {}),
                category: catSelect.value, todoId: todoSelect.value || (todoOf(draft.todoId) ? null : draft.todoId),
                start: iso(s), end: iso(f), pausedAt: null, pausedMs: Math.min(draft.pausedMs || 0, f - s), note: note.value.trim(),
            });
            dialog.close();
        };
        const dialog = sheet(tx(isNew ? '補登時段' : '編輯紀錄'),
            field(tx('類別'), catSelect), field(tx('待辦（選填）'), todoSelect), field(tx('開始'), from), field(tx('結束'), to), field(tx('備註'), note),
            el('div', { className: 'dialog-actions' },
                !isNew && button('secondary-button tt-danger', tx('刪除'), () => {
                    if (!window.confirm(tx('確定刪除這筆紀錄？'))) return;
                    remove(draft.id);
                    dialog.close();
                }),
                button('primary-button', tx('儲存'), submit)));
    }

    // 把紀錄 o 和 [s, f] 重疊的部分挖掉
    function trim(o, s, f) {
        const os = startMs(o), of = endMs(o);
        const ratio = (o.pausedMs || 0) / Math.max(1, of - os); // 暫停時間按比例留下
        const piece = (id, a, b) => ({ id, start: iso(a), end: iso(b), pausedMs: Math.round((b - a) * ratio) });
        const keepHead = os < s, keepTail = of > f;
        if (!keepHead && !keepTail) { remove(o.id); return; }
        if (keepHead) save(piece(o.id, os, s));
        if (keepTail) {
            save(keepHead
                ? { ...o, ...piece(newId(), f, of), created: iso(Date.now()) }
                : piece(o.id, f, of));
        }
    }

    function categorySheet(cat) {
        const draft = cat ? { ...cat } : { id: `c${newId()}`, name: '', icon: '✨', color: COLORS[9] };
        const name = el('input', { className: 'tt-input', maxLength: 12, value: draft.name });
        const picker = (values, key, render) => {
            const box = el('div', { className: 'tt-picker' });
            values.forEach(value => {
                const item = render(value);
                item.classList.toggle('on', draft[key] === value);
                item.addEventListener('click', () => {
                    draft[key] = value;
                    [...box.children].forEach(child => child.classList.toggle('on', child === item));
                });
                box.append(item);
            });
            return box;
        };
        const store = patch => {
            const exists = customCats.some(c => c.id === draft.id);
            run(() => window.StarwishData.save('timeCategories', { id: draft.id, ...(exists ? {} : { created: iso(Date.now()) }), ...patch }));
            dialog.close();
        };
        const dialog = sheet(tx(cat ? '管理類別' : '新增類別'),
            field(tx('名稱'), name),
            el('p', { className: 'tt-label' }, tx('顏色')),
            picker(COLORS, 'color', value => button('tt-swatch', '', null, { style: `background:${value}`, 'aria-label': `${tx('顏色')} ${value}` })),
            el('p', { className: 'tt-label' }, tx('圖示')),
            picker(ICONS, 'icon', value => button('tt-icon', value, null)),
            el('div', { className: 'dialog-actions' },
                cat && button('secondary-button tt-danger', tx('刪除'), () => store({ hidden: true })),
                button('primary-button', tx('儲存'), () => {
                    const value = name.value.trim();
                    if (!value) { toast(tx('請輸入類別名稱')); return; }
                    // 內建類別名稱沒改就不存，切換語言時才會跟著翻譯
                    store({ name: cat?.builtin && value === cat.name ? '' : value, icon: draft.icon, color: draft.color, hidden: false });
                })));
    }

    // --- 匯入 time_logger 的舊紀錄（同一個網域的瀏覽器資料） ---
    function oldData() {
        try {
            const data = JSON.parse(localStorage.getItem('tl_v1'));
            return Array.isArray(data?.recs) && Array.isArray(data?.cats) ? data : null;
        } catch { return null; }
    }
    function importOld() {
        const data = oldData();
        // id 固定由舊紀錄產生，重複匯入不會多出一份
        const list = data.recs.filter(r => r.id && r.e > r.s).map(r => ({
            id: `tl_${r.id}`, created: iso(r.s), todoId: null, category: String(r.c || 'other'),
            start: iso(r.s), end: iso(r.e), pausedAt: null, pausedMs: 0, note: String(r.n || ''),
        }));
        if (!list.length) { toast(tx('沒有可匯入的紀錄。')); return; }
        if (!window.confirm(tx('要匯入 {n} 筆舊紀錄嗎？請注意裡面可能有 time_logger 的範例紀錄。', { n: list.length }))) return;
        const known = new Set(categories(true).map(c => c.id));
        const extra = data.cats.filter(c => c.id && !known.has(c.id)).map(c => ({ id: String(c.id), created: iso(Date.now()), name: String(c.n || ''), color: COLORS.includes(c.c) ? c.c : COLORS[9] }));
        if (extra.length) run(() => window.StarwishData.saveAll('timeCategories', extra));
        saveAll(list);
        toast(tx('已匯入 {n} 筆紀錄。', { n: list.length }));
    }

    // --- 畫面 ---
    const page = el('section', { className: 'tt-page', hidden: true });

    function dateBar(showTotal = true) {
        const total = inDay().reduce((sum, e) => sum + spentWithin(e, day, addDays(day, 1)), 0);
        const picker = el('input', {
            type: 'date', className: 'tt-date', value: localInput(day).slice(0, 10),
            onchange: event => {
                if (!event.target.value) return;
                const [y, m, d] = event.target.value.split('-').map(Number);
                day = new Date(y, m - 1, d).getTime();
                render();
            },
        });
        return el('div', { className: 'tt-datebar' },
            button('tt-arrow', '‹', () => { day = addDays(day, -1); render(); }),
            picker,
            el('span', { className: 'tt-muted' }, new Date(day).toLocaleDateString(getLang(), { weekday: 'short' })),
            button('tt-arrow', '›', () => { day = addDays(day, 1); render(); }),
            showTotal && el('span', { className: 'tt-total' }, duration(total)));
    }

    function timerView() {
        const e = active();
        const cat = e && category(e.category);
        const todo = e && todoOf(e.todoId);
        const hero = el('div', { className: `tt-hero${e && !e.pausedAt ? ' tt-running' : ''}`, style: `--c:${cat?.color || 'var(--border-color)'}` },
            el('div', { className: 'tt-hero-name' }, e ? `${cat.icon} ${cat.name}` : tx('目前沒有進行中的計時')),
            todo && el('div', { className: 'tt-hero-todo' }, todo.summary),
            el('div', { className: 'tt-orbit' }, el('span', { className: 'tt-big', 'data-tt-clock': '' }, stopwatch(e ? spent(e) : 0))),
            el('div', { className: 'tt-muted' }, e ? tx(e.pausedAt ? '已暫停' : '記錄中') : tx('點選類別開始計時')),
            e && el('input', {
                className: 'tt-input', id: 'tt-note', placeholder: tx('備註'), value: e.note,
                onchange: event => save({ id: e.id, note: event.target.value.trim() }),
            }),
            e && el('div', { className: 'tt-buttons' },
                button('secondary-button', tx(e.pausedAt ? '繼續' : '暫停'), togglePause),
                button('primary-button', tx('停止並儲存'), stop)));
        const tiles = categories().map(c => button(`tt-tile${e?.category === c.id ? ' on' : ''}`,
            [el('span', { className: 'tt-tile-icon' }, c.icon), el('span', {}, c.name)],
            () => {
                if (editingCats) categorySheet(c);
                else if (active()?.category !== c.id || active()?.todoId != null) start(c.id);
                else if (active().pausedAt) togglePause();
            }, { style: `--c:${c.color}` }));
        return [hero,
            el('div', { className: `tt-grid${editingCats ? ' tt-editing' : ''}` }, tiles,
                editingCats && button('tt-tile', [el('span', { className: 'tt-tile-icon' }, '＋'), el('span', {}, tx('新增類別'))], () => categorySheet(null))),
            el('div', { className: 'tt-links' },
                button('tt-link', tx(editingCats ? '完成編輯' : '管理類別'), () => { editingCats = !editingCats; render(); }),
                oldData() && button('tt-link', tx('匯入霧境時光紀錄'), importOld))];
    }

    const openEntry = e => (e.end ? entrySheet(e) : (tab = 'timer', render()));

    function timelineView() {
        const next = addDays(day, 1);
        const track = el('div', { className: 'tt-track', style: `height:calc(var(--h) * 24)` });
        for (let h = 0; h < 24; h++) track.append(el('div', { className: 'tt-hour', style: `top:calc(var(--h) * ${h})` }, `${pad(h)}:00`));
        inDay().forEach(e => {
            const cat = category(e.category);
            const s = Math.max(startMs(e), day), f = Math.min(endMs(e), next);
            const hours = (f - s) / MIN / 60;
            const height = Math.max(20, hours * HOUR_PX - 2); // 只用來決定放不放得下第二行
            const label = todoOf(e.todoId)?.summary || e.note;
            track.append(button('tt-block', [el('b', {}, `${cat.icon} ${cat.name}`), ` ${clock(startMs(e))}–${e.end ? clock(endMs(e)) : ''}`,
                height >= 36 && label && el('div', {}, label)], () => openEntry(e),
            { style: `--c:${cat.color};top:calc(var(--h) * ${(s - day) / MIN / 60});height:max(var(--block-min, 20px), calc(var(--h) * ${hours} - 2px))` }));
        });
        if (day === startOfDay(Date.now())) track.append(el('div', { className: 'tt-now', style: `top:calc(var(--h) * ${(Date.now() - day) / MIN / 60})` }));
        return [dateBar(), track];
    }

    function listView() {
        const rows = el('div', { className: 'tt-list' });
        const fill = () => {
            const k = query.trim().toLowerCase();
            const list = inDay().reverse().filter(e => !k
                || `${category(e.category).name} ${e.note} ${todoOf(e.todoId)?.summary || ''}`.toLowerCase().includes(k));
            rows.replaceChildren(...(list.length ? list.map(e => {
                const cat = category(e.category);
                const todo = todoOf(e.todoId);
                return button('tt-row', [el('span', { className: 'tt-row-icon' }, cat.icon),
                    el('span', { className: 'tt-row-main' }, el('b', {}, cat.name),
                        el('small', {}, `${clock(startMs(e))} – ${e.end ? clock(endMs(e)) : tx(e.pausedAt ? '已暫停' : '記錄中')}`),
                        todo && el('small', { className: 'tt-row-todo' }, todo.summary),
                        e.note && el('small', {}, e.note)),
                    el('span', { className: 'tt-row-time' }, duration(spent(e)))], () => openEntry(e), { style: `--c:${cat.color}` });
            }) : [el('p', { className: 'empty-state' }, tx('這天還沒有紀錄'))]));
        };
        fill();
        return [dateBar(), el('input', {
            type: 'search', className: 'tt-input', id: 'tt-search', placeholder: tx('搜尋類別、備註或待辦'), value: query,
            oninput: event => { query = event.target.value; fill(); },
        }), rows];
    }

    function statsView() {
        const count = range === 'day' ? 1 : range === 'week' ? 7 : 30;
        const from = addDays(day, -(count - 1)), to = addDays(day, 1);
        const totals = new Map();
        entries.forEach(e => {
            const ms = spentWithin(e, from, to);
            if (ms >= MIN / 2) totals.set(e.category, (totals.get(e.category) || 0) + ms);
        });
        const sorted = [...totals].sort((a, b) => b[1] - a[1]);
        const sum = sorted.reduce((total, [, ms]) => total + ms, 0);

        const segments = el('div', { className: 'tt-seg' }, [['day', '日'], ['week', '週'], ['month', '月']].map(([key, label]) =>
            button(range === key ? 'on' : '', tx(label), () => { range = key; render(); })));

        // 長條：一天看每小時，其他看每天
        const buckets = count === 1
            ? Array.from({ length: 24 }, (_, h) => [day + h * 60 * MIN, day + (h + 1) * 60 * MIN, h % 6 === 0 ? h : ''])
            : Array.from({ length: count }, (_, i) => [addDays(from, i), addDays(from, i + 1), count <= 7 || i % 5 === 0 ? new Date(addDays(from, i)).getDate() : '']);
        const stacks = buckets.map(([a, b, label]) => ({ label, parts: sorted.map(([id]) => [id, entries.reduce((t, e) => (e.category === id ? t + spentWithin(e, a, b) : t), 0)]).filter(([, ms]) => ms) }));
        const max = Math.max(1, ...stacks.map(s => s.parts.reduce((t, [, ms]) => t + ms, 0)));

        let angle = 0;
        const gradient = sorted.map(([id, ms]) => `${category(id).color} ${angle}% ${angle += ms / sum * 100}%`).join(',');
        const chart = sum ? [
            el('div', { className: 'tt-card tt-pie-card' },
                el('div', { className: 'tt-pie', style: `background:conic-gradient(${gradient})` }, el('span', {}, duration(sum))),
                el('div', { className: 'tt-legend' }, sorted.map(([id, ms]) => el('div', {},
                    el('i', { style: `background:${category(id).color}` }), el('span', {}, category(id).name),
                    el('span', { className: 'tt-muted' }, `${duration(ms)} · ${Math.round(ms / sum * 100)}%`))))),
            el('div', { className: 'tt-card tt-bars' }, stacks.map(s => el('div', { className: 'tt-col' },
                el('div', { className: 'tt-stack' }, s.parts.map(([id, ms]) => el('u', { title: category(id).name, style: `height:${ms / max * 100}%;background:${category(id).color}` }))),
                el('i', {}, String(s.label))))),
        ] : [el('p', { className: 'empty-state' }, tx('這段期間沒有紀錄'))];

        // 累計時間和預估分鐘數比較（不受日期範圍限制）
        const linked = todos.map(item => [item, todoTotal(item.id)]).filter(([, ms]) => ms).sort((a, b) => b[1] - a[1]);
        const perTodo = linked.length ? el('div', { className: 'tt-card' }, el('h3', {}, tx('各待辦累計時間')),
            linked.map(([item, ms]) => el('div', { className: `tt-todo-total${item.estimateMinutes && ms > item.estimateMinutes * MIN ? ' over' : ''}` },
                el('span', { className: 'tt-todo-name' }, item.summary),
                el('span', { className: 'tt-todo-time' }, duration(ms)),
                el('label', {}, el('span', {}, tx('預估（分）')), el('input', {
                    type: 'number', min: 0, className: 'tt-input', id: `tt-est-${item.id}`, value: item.estimateMinutes ?? '',
                    onchange: event => setEstimate(item.id, event.target.value),
                }))))) : null;
        return [dateBar(false), segments, ...chart, perTodo];
    }

    function setEstimate(id, value) {
        const minutes = Math.round(Number(value));
        recordUndo();
        todos = todos.map(item => (item.id === id
            ? { ...item, estimateMinutes: minutes > 0 ? minutes : null, lastModified: iso(Date.now()) } : item));
        persistTodos();
        renderList();
        render();
    }

    function render() {
        if (!open) return;
        const host = document.querySelector(window.matchMedia('(min-width: 1024px)').matches ? '.pc-main-content' : '#mobile-ui');
        if (page.parentElement !== host) {
            if (host.id === 'mobile-ui') host.querySelector('.mobile-main').after(page);
            else host.append(page);
        }
        // 雲端資料更新時不要打斷正在輸入的欄位
        const focused = page.contains(document.activeElement) && document.activeElement.id
            ? { id: document.activeElement.id, value: document.activeElement.value } : null;
        const scroll = page.scrollTop;
        const views = { timer: timerView, timeline: timelineView, list: listView, stats: statsView };
        page.replaceChildren(
            el('div', { className: 'tt-head' }, el('h2', {}, `◷ ${tx('時間')}`), button('secondary-button', `＋ ${tx('補登時段')}`, () => entrySheet(null))),
            el('div', { className: 'tt-tabs', role: 'tablist' }, [['timer', '計時'], ['timeline', '時間軸'], ['list', '明細'], ['stats', '統計']].map(([key, label]) =>
                button(tab === key ? 'on' : '', tx(label), () => {
                    tab = key;
                    render();
                    if (key === 'timeline' && window.matchMedia('(min-width: 1024px)').matches) page.querySelector(day === startOfDay(Date.now()) ? '.tt-now' : '.tt-hour:nth-child(8)')?.scrollIntoView({ block: 'center' });
                }))),
            el('div', { className: `fit-flow${tab === 'timeline' ? ' tt-fill' : ''}`, 'data-fit-key': `time-${tab}` }, ...views[tab]().flat().filter(Boolean)));
        page.scrollTop = scroll;
        if (focused) {
            const input = document.getElementById(focused.id);
            if (input) { input.value = focused.value; input.focus(); }
        }
    }

    // --- 待辦清單上的計時按鈕與累計時間（app.js 的 renderList 呼叫） ---
    function decorateRow(row, todo) {
        const e = active();
        const running = e && String(e.todoId) === String(todo.id);
        const total = todoTotal(todo.id);
        if (total || running) {
            const estimate = todo.estimateMinutes;
            row.querySelector('.item-text').after(el('span', {
                className: `tt-chip${running ? ' running' : ''}${estimate && total > estimate * MIN ? ' over' : ''}`,
                'data-tt-todo': String(todo.id),
            }, chipText(todo, total)));
        }
        if ((todo.completed && !running) || !window.StarwishFirebase?.getUid()) return;
        const label = tx(running ? '停止計時' : '開始計時');
        row.querySelector('.delete-action').before(button(`task-action tt-play${running ? ' running' : ''}`, running ? '■' : '▶', event => {
            event.stopPropagation();
            if (String(active()?.todoId) === String(todo.id)) stop();
            else start('task', String(todo.id));
        }, { 'aria-label': `${label}：${todo.summary}`, title: label }));
    }
    const chipText = (todo, total) => `⏱ ${duration(total)}${todo.estimateMinutes ? ` / ${duration(todo.estimateMinutes * MIN)}` : ''}`;

    function tick() {
        const e = active();
        if (!e || e.pausedAt) return;
        const big = page.querySelector('[data-tt-clock]');
        if (big) big.textContent = stopwatch(spent(e));
        const todo = todoOf(e.todoId);
        if (todo) document.querySelectorAll(`[data-tt-todo="${CSS.escape(String(todo.id))}"]`)
            .forEach(node => { node.textContent = chipText(todo, todoTotal(todo.id)); });
    }

    // --- 開關這一頁 ---
    const navButtons = [
        button('pc-nav-item', [el('span', { className: 'nav-symbol', 'aria-hidden': 'true' }, '◷'), el('span', { className: 'pc-nav-text' })], null, { 'data-page': 'time' }),
        button('view-popup-item', '', null, { 'data-page': 'time' }),
    ];
    document.querySelector('.pc-nav-view[data-view="labels"]').after(navButtons[0]);
    document.querySelector('[data-view-popup]').append(navButtons[1]);
    function labelNav() {
        navButtons[0].querySelector('.pc-nav-text').textContent = tx('時間');
        navButtons[1].textContent = `◷ ${tx('時間')}`;
    }

    function setOpen(value) {
        open = value;
        document.body.classList.toggle('page-time', open);
        page.hidden = !open;
        navButtons[0].classList.toggle('pc-nav-active', open);
        navButtons[1].classList.toggle('view-popup-active', open);
        if (open) {
            document.querySelectorAll('[data-view]').forEach(b => b.classList.remove('pc-nav-active', 'view-popup-active'));
            render();
        } else {
            renderNavActive();
            renderList();
        }
    }

    document.addEventListener('click', event => {
        const nav = event.target.closest('[data-view], [data-page]');
        if (nav?.dataset.page === 'time') {
            sound('nav');
            document.querySelector('[data-view-popup]').hidden = true;
            setOpen(true);
        } else if (nav && open) {
            setOpen(false);
        } else if (open && event.target.closest('[data-add-blank]')) {
            event.stopPropagation(); // 手機底部的「＋」在這一頁是補登時段
            entrySheet(null);
        }
    }, true);

    // --- 登入狀態與資料監聽 ---
    function unwatch() {
        watching.forEach(stopWatching => stopWatching());
        watching = [];
        entries = [];
        customCats = [];
        document.querySelectorAll('.tt-sheet').forEach(d => d.close());
    }
    function refresh() {
        render();
        // 正在改待辦文字時不重畫清單
        if (!open && !activeEditInput && !activeDrag) renderList();
    }
    function watch() {
        unwatch();
        watching = [
            window.StarwishData.watch('timeEntries', list => { entries = list.filter(e => Date.parse(e.start)); refresh(); }),
            window.StarwishData.watch('timeCategories', list => { customCats = list; refresh(); }),
        ];
    }
    const wrap = (name, after) => {
        const original = window[name];
        window[name] = (...args) => { original?.(...args); after(); };
    };
    wrap('onFirebaseSignedIn', watch);
    wrap('onFirebaseSignedOut', () => { unwatch(); if (open) setOpen(false); });
    wrap('onLangChange', () => { labelNav(); render(); });

    window.matchMedia('(min-width: 1024px)').addEventListener('change', render);
    setInterval(tick, 1000);
    labelNav();
    window.StarwishTime = { decorateRow, categoryName: id => category(id).name };
})();
