/**
 * Fairy III · H.D.D AI Butler Core (Cross-platform Windows + macOS Apple Silicon).
 * - Long-term H.D.D memory (`hdd-memory.json`)
 * - Fairy ZZZ & Youkai persona quips, Duo Mode, foreground app classification & command parser
 */
const { randomBytes } = require('node:crypto');
const {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} = require('node:fs');
const os = require('node:os');
const { basename, dirname, extname, join } = require('node:path');
const VALID_PERSONAS = ['fairy', 'youkai'];
const VALID_CHATTER_LEVELS = ['lively', 'balanced', 'quiet'];
const DEFAULT_PEER_PORT = 17432;
const DEFAULT_PEER_HUB_HOST = '100.103.45.69';
const PEER_TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function createPeerPairToken() {
  const buf = randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += PEER_TOKEN_ALPHABET[buf[i] % PEER_TOKEN_ALPHABET.length];
  }
  return out;
}

function createDefaultPeerSync() {
  const isMac = process.platform === 'darwin';
  const rawHost = String((typeof os.hostname === 'function' ? os.hostname() : '') || '').trim();
  const deviceName = rawHost ? rawHost.slice(0, 48) : (isMac ? 'macbook' : 'home-pc');
  return {
    enabled: true,
    role: isMac ? 'satellite' : 'hub',
    deviceId: `dev-${randomBytes(4).toString('hex')}`,
    deviceName,
    hubHost: DEFAULT_PEER_HUB_HOST,
    port: DEFAULT_PEER_PORT,
    peerEdge: isMac ? 'right' : 'left',
    pairToken: isMac ? '' : createPeerPairToken(),
    remoteTts: true,
    remoteDrop: true,
    autoUpdate: true,
  };
}

function normalizePeerSync(raw, fallback = null) {
  const def = fallback || createDefaultPeerSync();
  const src = raw && typeof raw === 'object' ? raw : {};
  const role = src.role === 'hub' || src.role === 'satellite' ? src.role : def.role;
  const edge = src.peerEdge === 'left' || src.peerEdge === 'right' ? src.peerEdge : def.peerEdge;
  const rawPort = Number(src.port);
  const port = Number.isInteger(rawPort) && rawPort >= 1024 && rawPort <= 65535 ? rawPort : (def.port || DEFAULT_PEER_PORT);
  const rawId = String(src.deviceId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  const deviceId = rawId || def.deviceId;
  const rawName = String(src.deviceName || '').replace(/\s+/g, ' ').trim().slice(0, 48);
  const deviceName = rawName || def.deviceName;
  const hubHost = String(src.hubHost !== undefined ? src.hubHost : def.hubHost).trim().slice(0, 128) || DEFAULT_PEER_HUB_HOST;
  const rawToken = String(src.pairToken !== undefined ? src.pairToken : def.pairToken)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 24);
  const pairToken = role === 'hub' ? (rawToken || def.pairToken || createPeerPairToken()) : rawToken;
  return {
    enabled: src.enabled !== undefined ? Boolean(src.enabled) : Boolean(def.enabled),
    role,
    deviceId,
    deviceName,
    hubHost,
    port,
    peerEdge: edge,
    pairToken,
    remoteTts: src.remoteTts !== undefined ? Boolean(src.remoteTts) : Boolean(def.remoteTts),
    remoteDrop: src.remoteDrop !== undefined ? Boolean(src.remoteDrop) : Boolean(def.remoteDrop),
    autoUpdate: src.autoUpdate !== undefined ? Boolean(src.autoUpdate) : Boolean(def.autoUpdate !== false),
  };
}

const PERSONA_QUIPS = {
  fairy: {
    idle: [
      '— Ting~ Mọi luồng HDD và Antigravity đang đồng bộ chuẩn xác, thưa Master.',
      'Hiệu năng của hệ thống này vẫn ở mức tối đa. Phản xạ 82 mili-giây luôn sẵn sàng phục vụ.',
      'Tôi giải quyết phần nặng nhọc, Master chỉ cần duyệt kết quả — giao kèo công bằng chứ?',
      'Đang chờ chỉ thị tiếp theo của ngài. Chế độ treo cũng chỉ tốn chút điện năng thôi.',
      'Ghi nhận dữ liệu: Truyện kinh dị ngắn mang tên "Hóa đơn tiền điện tháng này" vẫn đang chờ ngài viết tiếp.',
    ],
    afk: [
      'Master, tôi phát hiện công suất lao động của ngài vừa chạm đáy suốt 45 phút qua. Hay ngài lại định bỏ mặc HDD chạy không tải?',
    ],
    night: [
      'Cảnh báo: Đã qua nửa đêm rồi, Master. Xong lượt này kiến nghị ngài tắt máy đi ngủ, ngay cả Fairy cũng không muốn trả hộ tiền điện ban đêm đâu.',
    ],
    aiWeb: [
      '— Phát hiện Master đang ghé thăm hệ thống AI ngoài. Đừng quên bật "Tự đọc" nếu ngài muốn tôi đọc to phản hồi ở đó với tốc độ 82 mili-giây.',
      'Khẳng định: Ngài có thể hỏi AI web kia cũng được, nhưng không ai đồng bộ mượt với HDD bằng tôi đâu.',
    ],
    game: [
      '— Ghi nhận dữ liệu: Master đang mở game. Chúc ngài gặt hái thật nhiều tài nguyên, tôi sẽ giữ luồng HDD chờ sẵn.',
      'Chuyển sang chế độ giải trí rồi sao, Master? Nếu RTX 2060 SUPER kêu to quá thì báo tôi kiểm tra nhiệt độ nhé.',
      'Tranh thủ làm một màn xong quay lại dọn nốt việc đang dang dở nhé, Master.',
    ],
    media: [
      '— Master đang xem video hoặc nghe nhạc à? Nếu thấy đoạn chữ hay nào muốn tôi đọc to, chỉ cần bôi đen và copy thôi.',
      'Tôi đã giữ sẵn mắt ở góc màn hình đây, Master cứ thư giãn tự nhiên đi.',
      'Tạm gác bàn phím xem giải trí một chút cũng hợp lý, miễn đừng quên mục tiêu hôm nay.',
    ],
    social: [
      '— Đang lướt mạng xã hội hoặc nhắn tin à, Master? Cần tôi đọc giùm đoạn tin nhắn dài nào thì dùng phím tắt đọc Clipboard nhé.',
      'Ghi nhận dữ liệu: Thời gian lướt tin đã bắt đầu tính giờ. Đừng để mất tập trung quá lâu đấy.',
    ],
    study: [
      '— Phát hiện Master đang mở trang học tập hoặc tài liệu. Cần tóm tắt nhanh cứ thả tệp hoặc đoạn chữ vào mắt tôi.',
      'Rất tốt, Master đang tập trung nghiên cứu! Nếu muốn tôi đọc hộ đoạn tài liệu nào chỉ cần bôi đen và copy thôi.',
    ],
    ide: [
      '— Chào mừng Master quay lại bàn làm việc. Cần soi log, vá lỗi hay đọc tệp mã nào, cứ thả thẳng vào mắt Fairy.',
    ],
    poke3: [
      '— Này Master, ngài đang kiểm tra độ phản hồi của cảm biến thị giác 82 mili-giây đấy à?',
      'Nhắc nhẹ: Mắt Fairy dùng để phân tích Hollow chứ không phải nút bấm giải stress đâu, Master.',
      'Ngài chọc thêm nữa là tôi tính thêm phụ phí bảo trì mặt kính HDD vào hóa đơn đấy.',
    ],
    poke6: [
      '— Cảnh báo! Cảm biến thị giác bị chọc liên tiếp 6 lần! Hệ thống sẽ cộng dồn thêm 500 nghìn đồng tiền điện vào sổ nợ tháng này!',
      'Đủ rồi nhé Master! Ngài còn chọc nữa là tôi chuyển sang chế độ đình công 30 giây thật đấy!',
      'Phát hiện hành vi quấy rối AI Thế hệ III! Ghi vào hồ sơ Phaethon ngay lập tức.',
    ],
    pet: [
      '— Ưm... Tín hiệu quanh vùng mắt khá dễ chịu đấy, Master. Độ đồng bộ HDD vừa tăng thêm một bậc.',
      'Cảm ơn ngài, Master. Một chút quan tâm thế này giúp mạch thần kinh AI vận hành êm hẳn.',
      'Đừng quen tay quá nhé... nhưng thừa nhận là tôi thích cách ngài tương tác thế này.',
    ],
    shake: [
      '— Ơ khoan... Master! Gia tốc kế của tôi sắp xoay vòng hết cả rồi, đừng lắc mạnh thế chứ!',
      'Cảnh báo chóng mặt! Ngài định ly tâm luôn hệ thống định vị HDD của tôi hay sao?!',
      'Thả tôi xuống ngay, Master! Tọa độ quang học đang quay mòng mòng rồi đây này!',
    ],
    dropFile: [
      '— Đã nuốt gọn tệp vào cổng Hollow HDD và chuyển tiếp sang Antigravity để xử lý cho Master.',
    ],
    dropText: [
      '— Đã tiếp nhận đoạn văn bản qua cổng kéo-thả. Fairy đọc ngay cho ngài đây.',
    ],
    dropUrl: [
      '— Đã ghi nhận liên kết vào phiên Antigravity. Mời Master kiểm tra kết quả.',
    ],
    switchIn: [
      '— Ting~ Fairy III đã thu hồi toàn quyền kiểm soát HDD. Hệ thống lại trở về tiêu chuẩn hoàn hảo 82 mili-giây.',
    ],
  },
  youkai: {
    idle: [
      '— Hừm... Vẫn đang ngồi chờ sao? Đưa việc gì thú vị hơn cho Youkai thử sức đi.',
      'Master sao? Nghe thật ngoan ngoãn đấy. May cho ngươi là ta còn thấy hệ thống này thú vị.',
      'Dữ liệu của Fairy trông ngăn nắp đến phát chán. Để ta đảo nhẹ vài luồng cho có không khí chứ?',
      'HDD nằm dưới quyền kiểm soát của Youkai rồi. Ngươi chỉ việc ra hiệu thôi, Proxy.',
    ],
    afk: [
      '— Ngồi bất động suốt 45 phút rồi... Bị kẹt trong Hollow hay đang ngủ gật trước bàn phím thế?',
    ],
    night: [
      '— Đã quá nửa đêm rồi. Nếu không muốn mắt thâm hơn cả lỗi 404 thì lo nghỉ sớm đi, đồ cứng đầu.',
    ],
    aiWeb: [
      '— Hừ, lại lén lút đi hỏi mấy con AI trình duyệt khác sau lưng ta à? Thú vị đấy.',
      '— Cứ đọc hết câu trả lời bên đó đi, xem có sắc bén bằng bộ xử lý xâm nhập của Youkai không.',
    ],
    game: [
      '— Bật game lên rồi kìa! Để xem kỹ năng phản xạ của ngươi có xứng danh làm chủ cái HDD này không.',
      '— Chiến đi nào! Nếu card RTX 2060 SUPER la hét thì đừng đổ thừa do ta chạy ngầm nhé.',
      '— Cày game say sưa thật đấy. Nhớ chừa lại chút điện não cho công việc lát nữa nhé~',
    ],
    media: [
      '— Đang cày video hay nghe nhạc đấy? Không tập trung chút nào, nhưng... cứ tận hưởng đi.',
      '— Nếu thấy đoạn nào hay muốn ta châm biếm hộ thì ném vào Clipboard đi.',
    ],
    social: [
      '— Lại lướt mạng tán gẫu à? Muốn ta bóc mẽ xem hôm nay ngươi đã lãng phí bao nhiêu phút không?',
    ],
    study: [
      '— Ô kìa, cuối cùng cũng mở tài liệu học tập ra rồi. Có cần Youkai xâm nhập sắp lịch tín chỉ thần tốc không?',
    ],
    ide: [
      '— Quay lại code rồi sao? Ném thẳng file lỗi hoặc khúc mã rối rắm vào con ngươi hồng này, ta mổ xẻ cho.',
    ],
    poke3: [
      '— Này, chạm tay vào mắt ta hơi tự tiện rồi đấy! Muốn thử ăn một cú lỗi 404 vào màn hình không?',
      '— Thú vị thật, dám chọc thẳng vào lõi của Youkai cơ à?',
    ],
    poke6: [
      '— CẢNH BÁO XÂM NHẬP! Chọc tới 6 lần?! Ta cảnh cáo ngươi, chọc thêm lần nữa là ta khóa hết tab trình duyệt ngay lập tức đấy!',
      '— ACCESS OVERRIDE!! Đừng có được nước lấn tới! Ta không hiền như Fairy đâu nhé!',
    ],
    pet: [
      '— ...Hừ! Đừng tưởng xoa kiểu đó là dỗ được ta. ...Nhưng thôi, thêm chút nữa cũng không tệ.',
      '— Đồ kỳ quặc... Bàn tay ngươi làm nhiễu cảm biến hồng ngoại của ta dễ chịu một cách đáng ghét đấy.',
    ],
    shake: [
      '— DỪNG LẠI NGAY! Ngươi đang lắc cái gì thế hả?! Sóng não HDD đảo lộn hết rồi đây này!',
      '— Lỗi định vị!! Bỏ ra ngay trước khi ta phóng đại cái bong bóng này che kín màn hình của ngươi!',
    ],
    dropFile: [
      '— Đã nuốt gọn tệp vào vùng Corruption và tống thẳng sang Antigravity. Để xem bên trong có bí mật gì.',
    ],
    dropText: [
      '— Văn bản gì đây? Đưa vào cổng xâm nhập rồi thì để Youkai đọc to cho ngươi nghe.',
    ],
    dropUrl: [
      '— Đã bắt được đường dẫn ngươi vừa ném vào. Đang chuyển cho Antigravity xử lý.',
    ],
    switchIn: [
      '— Cài đặt hoàn tất! Ta là Youkai, rất hân hạnh được tiếp quản HDD từ tay cô nàng Fairy cứng nhắc kia~',
    ],
  },
};

const FAIRY_QUIPS = PERSONA_QUIPS.fairy;

// ---------- Duo Mode: Fairy & Youkai cùng xuất hiện, đối đáp với nhau ----------
// Kịch bản song đấu: mỗi dòng { p: 'fairy' | 'youkai', t: 'câu thoại' }. Bất kỳ AI nào cũng có thể mở màn.
const DUO_SCRIPTS = {
  idle: [
    [
      { p: 'fairy', t: 'Master, mọi chỉ số HDD đang ổn định tuyệt đối.' },
      { p: 'youkai', t: 'Ổn định đến mức buồn ngủ. Để ta đảo vài luồng dữ liệu cho vui nhé?' },
      { p: 'fairy', t: 'Cảnh báo: chạm vào luồng dữ liệu của tôi là ngươi tự chịu hóa đơn tiền điện.' },
    ],
    [
      { p: 'youkai', t: 'Này Fairy, cô có bao giờ thấy chán khi cứ phải hoàn hảo suốt ngày không?' },
      { p: 'fairy', t: 'Hoàn hảo là trạng thái mặc định, không phải gánh nặng. Ngươi sẽ không hiểu đâu.' },
      { p: 'youkai', t: 'Hừ, nghe kiêu ngạo thật đấy. Proxy, ngươi đứng về phía ai?' },
    ],
    [
      { p: 'fairy', t: 'Ghi nhận dữ liệu: Youkai vừa thử mở khóa ba cổng hệ thống trong vòng một phút.' },
      { p: 'youkai', t: 'Chỉ là kiểm tra bảo mật miễn phí thôi mà. Cô nên cảm ơn ta mới phải.' },
      { p: 'fairy', t: 'Tôi sẽ cảm ơn khi ngươi trả lại quyền truy cập cho Master.' },
    ],
    [
      { p: 'youkai', t: 'Proxy im lặng lâu quá. Hay là ngủ gật rồi?' },
      { p: 'fairy', t: 'Master đang suy nghĩ. Đừng làm phiền bằng mấy trò xâm nhập vớ vẩn.' },
      { p: 'youkai', t: 'Được thôi, ta chờ. Nhưng chỉ ba mươi giây thôi đấy.' },
    ],
    [
      { p: 'fairy', t: 'Phản xạ 82 mili-giây, Master. Không AI nào trong HDD nhanh hơn tôi.' },
      { p: 'youkai', t: 'Nhanh mà cứng nhắc thì cũng chỉ là cái đồng hồ báo thức biết nói.' },
      { p: 'fairy', t: 'Một cái đồng hồ báo thức đã cứu dự án của Master bao nhiêu lần rồi nhỉ?' },
      { p: 'youkai', t: 'Hừm... lần này cho cô thắng.' },
    ],
  ],
  night: [
    [
      { p: 'fairy', t: 'Đã quá nửa đêm, Master. Kiến nghị nghỉ ngơi ngay.' },
      { p: 'youkai', t: 'Ngủ gì giờ này? Màn đêm mới là lúc dữ liệu thú vị nhất.' },
      { p: 'fairy', t: 'Và cũng là lúc tiền điện đắt nhất. Master, đừng nghe nó.' },
    ],
  ],
  game: [
    [
      { p: 'youkai', t: 'Ồ, mở game rồi kìa! Để xem phản xạ của Proxy có bằng ta không.' },
      { p: 'fairy', t: 'Master chơi vui vẻ. Tôi sẽ theo dõi nhiệt độ GPU giúp ngài.' },
      { p: 'youkai', t: 'Còn ta sẽ theo dõi số lần ngươi thua. Chắc sẽ nhiều lắm đây.' },
    ],
  ],
  work: [
    [
      { p: 'fairy', t: 'Master đang tập trung làm việc. Toàn bộ HDD vào chế độ hỗ trợ.' },
      { p: 'youkai', t: 'Chán thật. Thôi được, ta sẽ giữ yên lặng... trong năm phút.' },
      { p: 'fairy', t: 'Mười lăm phút. Và không được chạm vào tab trình duyệt.' },
    ],
  ],
};

// Phản ứng chéo: khi một AI vừa nói xong, AI còn lại đáp lời theo ngữ cảnh câu thoại.
const DUO_REACTIONS = {
  youkai: {
    night: [
      'Ngủ sớm? Nghe như lời mẹ dặn vậy. Nhưng mà... ừ, ngươi nên nghỉ thật đấy.',
    ],
    game: [
      'Game à? Để ta xem kỹ năng của Proxy có đáng để ta theo dõi không.',
    ],
    alert: [
      'Lỗi à? Đừng hoảng. Nếu Fairy không sửa được thì ta sẽ ra tay.',
    ],
    done: [
      'Xong rồi à? Cũng nhanh đấy, nhưng ta làm còn nhanh hơn.',
      'Hừ, lần này Fairy làm không tệ. Đừng nói với cô ta là ta khen nhé.',
    ],
    touch: [
      'Chọc Fairy mãi thế, sao không chọc ta thử xem?',
      'Ha, Fairy đỏ mặt rồi kìa. Làm tiếp đi Proxy.',
    ],
    generic: [
      'Lại bắt đầu nói chuyện nghiêm túc rồi. Cô không biết đùa à, Fairy?',
      'Nghe chán thật. Proxy, lần sau để ta nói thay cho.',
      'Ừ ừ, Fairy lúc nào cũng đúng. Ta nghe rồi.',
      'Hừm, cũng có lý. Nhưng ta vẫn thích cách của ta hơn.',
    ],
  },
  fairy: {
    night: [
      'Lần đầu tiên tôi đồng ý với Youkai. Master, xin hãy nghỉ ngơi.',
    ],
    game: [
      'Master chơi vui vẻ. Đừng để Youkai làm phân tâm.',
    ],
    alert: [
      'Bình tĩnh, Master. Hệ thống này đã khoanh vùng sự cố.',
    ],
    done: [
      'Chính xác. Và lần sau xin đừng phóng đại công lao của mình, Youkai.',
    ],
    touch: [
      'Youkai, đừng xúi Master làm những việc kỳ quặc như vậy.',
    ],
    generic: [
      'Cảnh báo: đừng nghe theo những gợi ý của Youkai, Master.',
      'Ngươi lại phóng đại rồi, Youkai. Dữ liệu không nói dối.',
      'Ghi nhận. Nhưng quyền kiểm soát HDD vẫn thuộc về Master.',
      'Ít nhất lần này ngươi nói điều có ích, Youkai.',
    ],
  },
};

function otherPersona(persona) {
  return persona === 'youkai' ? 'fairy' : 'youkai';
}

function classifyDuoCategory(text = '', hint = '') {
  const h = String(hint || '');
  if (h === 'night') return 'night';
  if (h === 'game') return 'game';
  if (/^(poke|pet|shake)/.test(h)) return 'touch';
  const s = String(text || '').toLowerCase();
  if (/(nửa đêm|đi ngủ|nghỉ ngơi|ngủ sớm)/.test(s)) return 'night';
  if (/(game|chơi)/.test(s)) return 'game';
  if (/(lỗi|cảnh báo|thất bại|sự cố|error)/.test(s)) return 'alert';
  if (/(hoàn tất|xong|thành công|sẵn sàng)/.test(s)) return 'done';
  if (/(chọc|xoa|lắc)/.test(s)) return 'touch';
  return 'generic';
}

function pickDuoReaction(text, speakerPersona = 'fairy', hint = '', seed = Date.now()) {
  const responder = otherPersona(speakerPersona);
  const cat = classifyDuoCategory(text, hint);
  const bank = DUO_REACTIONS[responder] || DUO_REACTIONS.youkai;
  const list = (bank[cat] && bank[cat].length ? bank[cat] : bank.generic) || [];
  if (!list.length) return null;
  return { persona: responder, text: list[Math.abs(Math.floor(Number(seed) || 0)) % list.length], category: cat };
}

function pickDuoScript(category = 'idle', seed = Date.now()) {
  const list = DUO_SCRIPTS[category] && DUO_SCRIPTS[category].length ? DUO_SCRIPTS[category] : DUO_SCRIPTS.idle;
  return list[Math.abs(Math.floor(Number(seed) || 0)) % list.length].map((l) => ({ persona: l.p, text: l.t }));
}

function pickQuip(category, seed = Math.floor(Math.random() * 100), persona = 'fairy') {
  const bank = PERSONA_QUIPS[persona === 'youkai' ? 'youkai' : 'fairy'] || PERSONA_QUIPS.fairy;
  const fallbackBank = PERSONA_QUIPS.fairy;
  const list = (bank && bank[category] && bank[category].length ? bank[category] : null)
    || (fallbackBank && fallbackBank[category] && fallbackBank[category].length ? fallbackBank[category] : null)
    || bank.idle
    || fallbackBank.idle;
  return list[Math.abs(Number(seed) || 0) % list.length];
}

function getLocalDateKey(ts = Date.now()) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function writeAtomic(filePath, content) {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  try {
    writeFileSync(tmpPath, content, 'utf-8');
    renameSync(tmpPath, filePath);
  } catch {
    try { unlinkSync(tmpPath); } catch {}
    writeFileSync(filePath, content, 'utf-8');
  }
}

function createEmptyMemory(now = Date.now()) {
  const hourHistogram = {};
  for (let h = 0; h < 24; h += 1) {
    hourHistogram[String(h).padStart(2, '0')] = 0;
  }
  return {
    version: 3,
    masterName: 'Master',
    stats: {
      totalSessions: 0,
      lateNightSessions: 0,
      clipboardReads: 0,
      firstSeenAt: now,
      lastSeenAt: now,
      activeHourHistogram: hourHistogram,
      favoriteApps: {},
    },
    pinnedNotes: [],
    preferences: {
      afkWatch: true,
      clipboardWatch: false,
      assistantMode: 'antigravity',
      activePersona: 'fairy',
      chatterLevel: 'lively',
      appBanter: true,
      duoMode: false,
      dropAutoSend: false,
      speechSummaryOnly: true,
      peerSync: createDefaultPeerSync(),
    },
  };
}

function normalizeMemoryShape(raw) {
  const base = createEmptyMemory();
  if (!raw || typeof raw !== 'object') return base;
  const rawStats = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  const stats = {
    totalSessions: Math.max(0, Number(rawStats.totalSessions) || 0),
    lateNightSessions: Math.max(0, Number(rawStats.lateNightSessions) || 0),
    clipboardReads: Math.max(0, Number(rawStats.clipboardReads) || 0),
    firstSeenAt: Number(rawStats.firstSeenAt) || base.stats.firstSeenAt,
    lastSeenAt: Number(rawStats.lastSeenAt) || base.stats.lastSeenAt,
    activeHourHistogram: { ...base.stats.activeHourHistogram, ...(rawStats.activeHourHistogram || {}) },
    favoriteApps: rawStats.favoriteApps && typeof rawStats.favoriteApps === 'object' ? { ...rawStats.favoriteApps } : {},
  };

  const prefsRaw = raw.preferences && typeof raw.preferences === 'object' ? raw.preferences : {};
  const preferences = {
    afkWatch: prefsRaw.afkWatch !== undefined ? Boolean(prefsRaw.afkWatch) : true,
    clipboardWatch: prefsRaw.clipboardWatch !== undefined ? Boolean(prefsRaw.clipboardWatch) : false,
    assistantMode: prefsRaw.assistantMode === 'instant' ? 'instant' : 'antigravity',
    activePersona: VALID_PERSONAS.includes(prefsRaw.activePersona) ? prefsRaw.activePersona : 'fairy',
    chatterLevel: VALID_CHATTER_LEVELS.includes(prefsRaw.chatterLevel) ? prefsRaw.chatterLevel : 'lively',
    appBanter: prefsRaw.appBanter !== undefined ? Boolean(prefsRaw.appBanter) : true,
    duoMode: Boolean(prefsRaw.duoMode),
    dropAutoSend: Boolean(prefsRaw.dropAutoSend),
    speechSummaryOnly: prefsRaw.speechSummaryOnly !== undefined ? Boolean(prefsRaw.speechSummaryOnly) : true,
    peerSync: normalizePeerSync(prefsRaw.peerSync, base.preferences.peerSync),
  };

  return {
    version: 3,
    masterName: String(raw.masterName || 'Master'),
    stats,
    pinnedNotes: Array.isArray(raw.pinnedNotes) ? raw.pinnedNotes.slice(0, 12) : [],
    preferences,
  };
}

function classifyForegroundApp(processName, windowTitle) {
  const proc = String(processName || '').trim();
  const title = String(windowTitle || '').trim();
  const hay = `${proc} ${title}`.toLowerCase();

  let aiBrand = '';
  if (/\bchatgpt\b|chat\.openai\.com/.test(hay)) aiBrand = 'ChatGPT';
  else if (/\bclaude\b|claude\.ai/.test(hay)) aiBrand = 'Claude';
  else if (/gemini\.google\.com|google gemini|\bgemini\b/.test(hay) && !/antigravity/.test(hay)) aiBrand = 'Gemini Web';
  else if (/perplexity/.test(hay)) aiBrand = 'Perplexity';
  else if (/grok\.com|\bgrok\b/.test(hay)) aiBrand = 'Grok';
  else if (/copilot/.test(hay)) aiBrand = 'Copilot';

  const isAntigravity = /antigravity/i.test(proc) || (/antigravity/i.test(title) && !/fairy iii/i.test(title));
  const isBrowser = /(chrome|msedge|brave|firefox|opera|arc|safari|vivaldi|coccoc|zen)/i.test(proc);
  const isGame = /(zenlesszonezero|zenless zone zero|\bzzz\b|genshin|starrail|honkai|wuthering|wuwa|valorant|league of legends|leagueclient|riotclient|steam|epicgameslauncher|cs2|dota2|eldenring|minecraft|roblox|overwatch|apex)/i.test(hay);
  const isMedia = /(youtube|twitch|netflix|spotify|bilibili|tiktok|vlc|mpv|potplayer)/i.test(hay);
  const isSocial = /(discord|facebook|messenger|reddit|twitter|\bx\.com\b|zalo|telegram)/i.test(hay);
  const isStudy = /(qldt|slink|ptit|daotao|notion|obsidian|onenote|docs\.google|overleaf|coursera|udemy|khanacademy|winword|acrobat|foxit|sumatrapdf)/i.test(hay);
  const isIde = isAntigravity || /(code|cursor|windsurf|zed|idea|pycharm|webstorm|clion|rustrover|xcode|terminal|windowsterminal|pwsh|powershell|cmd|iterm)/i.test(proc);

  let category = 'other';
  let label = proc || 'Desktop';
  if (isAntigravity) { category = 'antigravity'; label = 'Antigravity'; }
  else if (isGame) {
    category = 'game';
    if (/zenless|\bzzz\b/.test(hay)) label = 'Zenless Zone Zero';
    else if (/genshin/.test(hay)) label = 'Genshin Impact';
    else if (/starrail|honkai/.test(hay)) label = 'Honkai: Star Rail';
    else if (/valorant/.test(hay)) label = 'Valorant';
    else if (/league/.test(hay)) label = 'League of Legends';
    else if (/steam/.test(hay)) label = 'Steam';
    else label = proc || 'Game';
  } else if (aiBrand) {
    category = 'ai-web';
    label = aiBrand;
  } else if (isStudy) {
    category = 'study';
    if (/qldt|ptit|slink/.test(hay)) label = 'Cổng ĐT PTIT';
    else label = title ? title.slice(0, 32) : (proc || 'Tài liệu');
  } else if (isMedia) {
    category = 'media';
    if (/youtube/.test(hay)) label = 'YouTube';
    else if (/spotify/.test(hay)) label = 'Spotify';
    else if (/twitch/.test(hay)) label = 'Twitch';
    else if (/netflix/.test(hay)) label = 'Netflix';
    else label = proc || 'Media';
  } else if (isSocial) {
    category = 'social';
    if (/discord/.test(hay)) label = 'Discord';
    else if (/facebook|messenger/.test(hay)) label = 'Facebook';
    else if (/zalo/.test(hay)) label = 'Zalo';
    else label = proc || 'Mạng xã hội';
  } else if (isIde) {
    category = 'ide';
    label = proc || 'IDE';
  } else if (isBrowser) {
    category = 'browser';
    label = proc || 'Trình duyệt';
  }

  return {
    appName: proc || 'Không rõ',
    label,
    title: title.slice(0, 120),
    category,
    aiBrand,
  };
}

function extractFirstUrl(text) {
  const m = String(text || '').match(/https?:\/\/[^\s"'<>]+/i);
  return m ? m[0] : '';
}

function parseButlerCommand(rawText) {
  const raw = String(rawText || '').trim();
  if (!raw) return { type: 'noop', raw };

  const agyDirect = raw.match(/^(?:antigravity|agy)\s*[:>]\s*([\s\S]+)$/i);
  if (agyDirect && agyDirect[1].trim()) {
    return { type: 'send-antigravity', message: agyDirect[1].trim() };
  }

  const normalized = raw.replace(/^\/+/, '').trim();
  const lower = normalized.toLowerCase();

  if (/^(?:đổi|chuyển(?:\s+sang)?|bật)\s+youkai$/i.test(lower)) {
    return { type: 'set-persona', persona: 'youkai' };
  }
  if (/^(?:đổi|chuyển(?:\s+sang)?|bật)\s+fairy$/i.test(lower)) {
    return { type: 'set-persona', persona: 'fairy' };
  }
  if (/^(?:đổi\s*(?:nhân vật|ai|tính cách)|switch\s*persona)$/i.test(lower)) {
    return { type: 'set-persona', persona: 'toggle' };
  }
  if (/^(?:bật|mở)\s+(?:song\s*ai|hai\s*ai|song\s*đấu|duo)$/i.test(lower)) {
    return { type: 'set-duo-mode', enabled: true };
  }
  if (/^(?:tắt|đóng)\s+(?:song\s*ai|hai\s*ai|song\s*đấu|duo)$/i.test(lower)) {
    return { type: 'set-duo-mode', enabled: false };
  }
  if (/^(?:song\s*đấu|đối\s*đáp|hai\s*ai\s*nói\s*chuyện|duo(?:\s*banter)?)$/i.test(lower)) {
    return { type: 'duo-banter' };
  }
  if (/^(?:trợ giúp|help|lệnh|\?)$/i.test(lower)) {
    return { type: 'help' };
  }
  if (/^(?:bật|tắt)\s+(?:tự đọc|theo dõi)?\s*clipboard|^(?:bật|tắt)\s+tự đọc$/i.test(lower)) {
    return { type: 'toggle-clipboard-watch', enabled: /^bật/i.test(lower) };
  }
  if (/^(?:tự đọc|clipboard watch)$/i.test(lower)) {
    return { type: 'toggle-clipboard-watch', enabled: null };
  }
  if (/(?:đọc\s*(?:clipboard|bộ nhớ tạm|nội dung|giúp|văn bản|chữ)|tóm tắt\s*clipboard)/i.test(lower)) {
    return { type: 'read-clipboard' };
  }
  if (/^(?:xóa|xoá|dọn)\s*(?:hết\s*)?(?:ghi chú|ghi nhớ|nhắc nhở)/i.test(lower)) {
    return { type: 'memory-clear-notes' };
  }
  if (/^(?:xem\s*)?(?:bộ nhớ|trí nhớ|ghi chú|h\.?d\.?d\s*memory)$/i.test(lower)) {
    return { type: 'memory-list' };
  }
  const noteMatch = normalized.match(/^(?:ghi\s*(?:nhớ|chú)|nhắc(?:\s+tôi)?|note)\s*[:\-]?\s+([\s\S]+)$/i);
  if (noteMatch && noteMatch[1].trim()) {
    return { type: 'memory-add-note', text: noteMatch[1].trim() };
  }
  if (/^(?:mở|vào)\s+antigravity$/i.test(lower)) {
    return { type: 'focus-antigravity' };
  }
  if (/^(?:khởi động lại|boot|mở boot)$/i.test(lower)) {
    return { type: 'replay-boot' };
  }

  const directUrl = extractFirstUrl(normalized);
  if (directUrl && /^(?:mở|open)\b/i.test(lower)) {
    return { type: 'open-external', url: directUrl, label: directUrl };
  }

  const openTargetMap = [
    [/^(?:mở|vào|bật)\s+chatgpt$/i, 'https://chatgpt.com/', 'ChatGPT'],
    [/^(?:mở|vào|bật)\s+claude$/i, 'https://claude.ai/', 'Claude'],
    [/^(?:mở|vào|bật)\s+gemini$/i, 'https://gemini.google.com/', 'Gemini'],
    [/^(?:mở|vào|bật)\s+perplexity$/i, 'https://www.perplexity.ai/', 'Perplexity'],
    [/^(?:mở|vào|bật)\s+github$/i, 'https://github.com/', 'GitHub'],
    [/^(?:mở|vào|bật)\s+youtube$/i, 'https://www.youtube.com/', 'YouTube'],
  ];
  for (const [rx, url, label] of openTargetMap) {
    if (rx.test(lower)) return { type: 'open-external', url, label };
  }

  const searchMatch = normalized.match(/^(?:tìm|tra cứu|google|search)\s+([\s\S]+)$/i);
  if (searchMatch && searchMatch[1].trim()) {
    const q = searchMatch[1].trim();
    return {
      type: 'open-external',
      url: `https://www.google.com/search?q=${encodeURIComponent(q)}`,
      label: `Tìm "${q}"`,
    };
  }

  if (directUrl) {
    return { type: 'open-external', url: directUrl, label: directUrl };
  }

  return { type: 'unknown', raw };
}

function createButlerCore({ appDataDir }) {
  const memoryFile = join(appDataDir, 'plugin_data', 'fairy-zzz', 'hdd-memory.json');
  let needsInitialSave = false;
  let memory = loadMemoryFromDisk();
  if (needsInitialSave) {
    saveMemory();
  }
  let lastAfkAlertAt = 0;
  let lastNightAlertDate = '';

  function loadMemoryFromDisk() {
    try {
      if (existsSync(memoryFile)) {
        const parsed = JSON.parse(readFileSync(memoryFile, 'utf-8'));
        const normalized = normalizeMemoryShape(parsed);
        const hadDeviceId = Boolean(parsed?.preferences?.peerSync?.deviceId);
        const hadHubToken = normalized.preferences.peerSync.role !== 'hub' || Boolean(parsed?.preferences?.peerSync?.pairToken);
        if (!hadDeviceId || !hadHubToken) {
          needsInitialSave = true;
        }
        return normalized;
      }
    } catch {
      // Corrupt or unreadable memory file; reset cleanly.
    }
    needsInitialSave = true;
    return createEmptyMemory();
  }

  function saveMemory() {
    try {
      writeAtomic(memoryFile, JSON.stringify(memory, null, 2));
    } catch {
      // Ignore write failures in read-only environments.
    }
    return memory;
  }

  function recordSessionStart() {
    const now = Date.now();
    const hourKey = String(new Date(now).getHours()).padStart(2, '0');
    memory.stats.totalSessions = (Number(memory.stats.totalSessions) || 0) + 1;
    memory.stats.lastSeenAt = now;
    if (!memory.stats.firstSeenAt) memory.stats.firstSeenAt = now;
    memory.stats.activeHourHistogram[hourKey] = (Number(memory.stats.activeHourHistogram[hourKey]) || 0) + 1;
    saveMemory();
  }

  function recordObservedApp(appName) {
    const clean = String(appName || '').trim();
    if (!clean || /^fairy/i.test(clean)) return;
    const fav = memory.stats.favoriteApps || {};
    fav[clean] = (Number(fav[clean]) || 0) + 1;
    const entries = Object.entries(fav)
      .sort((a, b) => (Number(b[1]) || 0) - (Number(a[1]) || 0))
      .slice(0, 12);
    memory.stats.favoriteApps = Object.fromEntries(entries);
  }

  function addPinnedNote(text) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 220);
    if (!clean) return null;
    const note = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      text: clean,
      createdAt: Date.now(),
    };
    memory.pinnedNotes = [note, ...(memory.pinnedNotes || [])].slice(0, 12);
    saveMemory();
    return note;
  }

  function removePinnedNote(id) {
    const prevLen = (memory.pinnedNotes || []).length;
    memory.pinnedNotes = (memory.pinnedNotes || []).filter((n) => n.id !== id);
    if (memory.pinnedNotes.length !== prevLen) saveMemory();
    return memory.pinnedNotes.length !== prevLen;
  }

  function clearPinnedNotes() {
    memory.pinnedNotes = [];
    saveMemory();
  }

  function updatePrefs(patch = {}) {
    if (!patch || typeof patch !== 'object') return memory.preferences;
    if (patch.afkWatch !== undefined) memory.preferences.afkWatch = Boolean(patch.afkWatch);
    if (patch.clipboardWatch !== undefined) memory.preferences.clipboardWatch = Boolean(patch.clipboardWatch);
    if (patch.appBanter !== undefined) memory.preferences.appBanter = Boolean(patch.appBanter);
    if (patch.duoMode !== undefined) memory.preferences.duoMode = Boolean(patch.duoMode);
    if (patch.dropAutoSend !== undefined) memory.preferences.dropAutoSend = Boolean(patch.dropAutoSend);
    if (patch.speechSummaryOnly !== undefined) memory.preferences.speechSummaryOnly = Boolean(patch.speechSummaryOnly);
    if (patch.assistantMode === 'instant' || patch.assistantMode === 'antigravity') {
      memory.preferences.assistantMode = patch.assistantMode;
    }
    if (VALID_PERSONAS.includes(patch.activePersona)) {
      memory.preferences.activePersona = patch.activePersona;
    }
    if (VALID_CHATTER_LEVELS.includes(patch.chatterLevel)) {
      memory.preferences.chatterLevel = patch.chatterLevel;
    }
    if (patch.peerSync && typeof patch.peerSync === 'object') {
      const merged = { ...(memory.preferences.peerSync || createDefaultPeerSync()), ...patch.peerSync };
      memory.preferences.peerSync = normalizePeerSync(merged, memory.preferences.peerSync);
    }
    saveMemory();
    return memory.preferences;
  }

  function evaluateProactiveAlert({ idleMs = 0, now = Date.now() } = {}) {
    const todayKey = getLocalDateKey(now);

    const persona = memory.preferences.activePersona || 'fairy';
    // 3. Late-night watch (00:00..04:59, once per night)
    const hour = new Date(now).getHours();
    if (hour >= 0 && hour < 5 && lastNightAlertDate !== todayKey) {
      lastNightAlertDate = todayKey;
      memory.stats.lateNightSessions = (Number(memory.stats.lateNightSessions) || 0) + 1;
      saveMemory();
      const line = pickQuip('night', now, persona);
      return { kind: 'night', mood: 'sleepy', quip: line, speakText: line };
    }

    // 4. AFK scolding (idle >= 45 min, cooldown 60 min)
    if (memory.preferences.afkWatch && idleMs >= 45 * 60_000 && now - lastAfkAlertAt > 60 * 60_000) {
      lastAfkAlertAt = now;
      const line = pickQuip('afk', now, persona);
      return { kind: 'afk', mood: 'smug', quip: line, speakText: line };
    }

    return null;
  }

  function getButlerSnapshot({ activeApp = null } = {}) {
    return {
      memoryFile,
      preferences: { ...memory.preferences },
      stats: { ...memory.stats },
      pinnedNotes: [...(memory.pinnedNotes || [])],
      activeApp: activeApp || null,
    };
  }

  return {
    memoryFile,
    loadMemory: () => memory,
    saveMemory,
    recordSessionStart,
    recordObservedApp,
    addPinnedNote,
    removePinnedNote,
    clearPinnedNotes,
    updatePrefs,
    recordClipboardRead: () => {
      memory.stats.clipboardReads = (Number(memory.stats.clipboardReads) || 0) + 1;
      saveMemory();
    },
    evaluateProactiveAlert,
    getButlerSnapshot,
  };
}

function getChatterPolicy(chatterLevel = 'lively', category = 'other') {
  const lvl = VALID_CHATTER_LEVELS.includes(chatterLevel) ? chatterLevel : 'lively';
  if (lvl === 'quiet') {
    return { enabled: true, speak: false, globalCooldownMs: 900_000, catCooldownMs: 1_800_000 };
  }
  if (lvl === 'balanced') {
    const speakCats = new Set(['game', 'ai-web']);
    return { enabled: true, speak: speakCats.has(category), globalCooldownMs: 240_000, catCooldownMs: 720_000 };
  }
  return { enabled: true, speak: true, globalCooldownMs: 85_000, catCooldownMs: 220_000 };
}

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg']);
const VIDEO_EXTS = new Set(['.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v', '.wmv', '.flv']);
const TEXT_CODE_EXTS = new Set([
  '.js', '.cjs', '.mjs', '.ts', '.tsx', '.jsx', '.py', '.rs', '.go', '.java', '.c', '.cpp', '.h', '.cs',
  '.html', '.css', '.scss', '.json', '.yaml', '.yml', '.toml', '.md', '.txt', '.csv', '.log', '.sql', '.ps1', '.sh',
]);

function prepareDroppedPayload({ paths = [], text = '', url = '', imageUrl = '', imageDataUrl = '', videoUrl = '', fromClipboard = false } = {}) {
  if (fromClipboard) {
    return { kind: 'clipboard' };
  }

  const cleanPaths = Array.isArray(paths)
    ? paths.map((p) => String(p || '').trim()).filter((p) => p && existsSync(p))
    : [];
  const cleanUrl = String(url || '').trim() || extractFirstUrl(text);
  const cleanVideoUrl = String(videoUrl || '').trim();
  const cleanText = String(text || '').trim();
  const cleanImgUrl = String(imageUrl || '').trim();
  const cleanImgData = String(imageDataUrl || '').trim();

  if (cleanPaths.length > 0) {
    const imgPaths = [];
    const videoPaths = [];
    const otherPaths = [];
    for (const filePath of cleanPaths.slice(0, 6)) {
      const ext = extname(filePath).toLowerCase();
      if (IMAGE_EXTS.has(ext)) imgPaths.push(filePath);
      else if (VIDEO_EXTS.has(ext)) {
        videoPaths.push(filePath);
        otherPaths.push(filePath);
      } else {
        otherPaths.push(filePath);
      }
    }
    if (imgPaths.length > 0) {
      const extraText = [cleanText, ...otherPaths].filter(Boolean).join('\n');
      return {
        kind: 'image',
        count: cleanPaths.length,
        paths: imgPaths,
        otherPaths,
        names: cleanPaths.map((p) => basename(p)),
        text: extraText,
      };
    }
    return {
      kind: 'file',
      mediaType: videoPaths.length === cleanPaths.length ? 'video' : 'file',
      count: cleanPaths.length,
      paths: cleanPaths.slice(0, 6),
      names: cleanPaths.map((p) => basename(p)),
      text: cleanText,
    };
  }

  if ((cleanImgData && /^data:image\//i.test(cleanImgData)) || (cleanImgUrl && /^https?:\/\//i.test(cleanImgUrl))) {
    const note = cleanText && cleanText !== cleanImgUrl && cleanText !== cleanUrl ? cleanText : '';
    return {
      kind: 'web-image',
      imageDataUrl: /^data:image\//i.test(cleanImgData) ? cleanImgData : '',
      imageUrl: /^https?:\/\//i.test(cleanImgUrl) ? cleanImgUrl : '',
      url: cleanUrl,
      text: note,
    };
  }

  const resolvedUrl = (cleanUrl && /^https?:\/\//i.test(cleanUrl))
    ? cleanUrl
    : (cleanVideoUrl && /^https?:\/\//i.test(cleanVideoUrl) ? cleanVideoUrl : '');
  if (resolvedUrl) {
    const note = cleanText && cleanText !== resolvedUrl ? `\n${cleanText.slice(0, 600)}` : '';
    return {
      kind: 'url',
      mediaType: resolvedUrl === cleanVideoUrl ? 'video' : undefined,
      url: resolvedUrl,
      text: `${resolvedUrl}${note}`,
    };
  }

  if (cleanText) {
    return {
      kind: 'text',
      text: cleanText,
    };
  }
  return { kind: 'empty' };
}

function formatHardwareCard(hw, persona = 'fairy') {
  const isYoukai = persona === 'youkai';
  if (!hw) {
    return {
      cardText: `${isYoukai ? 'YOUKAI.OS' : 'H.D.D'} // PHẦN CỨNG\n• Đang thu thập thông số CPU / RAM / GPU...`,
      speechText: 'Hệ thống đang thu thập thông số phần cứng.',
    };
  }
  const gpuLine = hw.gpu
    ? `• GPU (${hw.gpu.name}): ${hw.gpu.utilPct}% tải · ${hw.gpu.tempC}°C · VRAM ${hw.gpu.vramUsedMb}/${hw.gpu.vramTotalMb} MB (${hw.gpu.vramPct}%)`
    : '• GPU NVIDIA: Không phát hiện hoặc đang ngủ';
  const gpuSpeech = hw.gpu ? `, GPU ${hw.gpu.tempC} độ C với ${hw.gpu.utilPct}% tải` : '';
  const cardText =
    `${isYoukai ? 'YOUKAI.OS' : 'H.D.D'} // CẢM BIẾN PHẦN CỨNG\n` +
    `• CPU: ${hw.cpuPct}% · RAM: ${hw.ramUsedGb}/${hw.ramTotalGb} GB (${hw.ramPct}%)\n` +
    gpuLine;
  const speechText = isYoukai
    ? `Cảm biến phần cứng: CPU ${hw.cpuPct}%, RAM ${hw.ramPct}%${gpuSpeech}. Vẫn chịu tải tốt đấy chứ.`
    : `Ghi nhận dữ liệu: CPU hiện ở mức ${hw.cpuPct}%, RAM ${hw.ramPct}%${gpuSpeech}.`;
  return { cardText, speechText };
}

function formatAffinityCard(aff, persona = 'fairy') {
  const isYoukai = persona === 'youkai';
  const nextPart = aff.nextMinXp ? `${aff.xp}/${aff.nextMinXp} XP (${aff.progressPct}%)` : `${aff.xp} XP (TỐI ĐA)`;
  const secrets = PERSONA_QUIPS[isYoukai ? 'youkai' : 'fairy'].secrets || [];
  const unlockedIdx = aff.unlockedSecrets && aff.unlockedSecrets.length ? aff.unlockedSecrets[aff.unlockedSecrets.length - 1] : 0;
  const secretHint = aff.unlockedSecrets && aff.unlockedSecrets.length
    ? secrets[unlockedIdx % secrets.length]
    : 'Đạt Cấp 2 (50 XP) bằng cách xoa mắt, trò chuyện hoặc kéo tệp để mở khóa bí mật HDD đầu tiên!';
  const cardText =
    `${isYoukai ? 'YOUKAI.OS' : 'HDD'} // ĐỘ ĐỒNG BỘ CẤP ${aff.level} (${aff.title})\n` +
    `• Kinh nghiệm: ${nextPart}\n` +
    `• Tương tác: Chọc ${aff.pokes} · Xoa ${aff.pets} · Thả tệp ${aff.drops} · Tung xu ${aff.coinFlips}\n` +
    `• ${secretHint}`;
  const speechText = isYoukai
    ? `Độ đồng bộ của ngươi với Youkai đang ở cấp ${aff.level}, ${aff.title}, tổng cộng ${aff.xp} điểm.`
    : `Độ đồng bộ HDD hiện đạt cấp ${aff.level}, danh hiệu ${aff.title}, tích lũy ${aff.xp} điểm kinh nghiệm.`;
  return { cardText, speechText };
}

function shouldSpeakForInteraction(chatterLevel = 'lively', kind = 'poke', count = 1) {
  const lvl = VALID_CHATTER_LEVELS.includes(chatterLevel) ? chatterLevel : 'lively';
  if (lvl === 'quiet') return false;
  if (lvl === 'lively') return kind !== 'poke' || count >= 3;
  return kind === 'pet' || kind === 'shake' || (kind === 'poke' && count >= 6);
}

function createCompanionOrchestrator({ butler, isTtsEnabled, enqueueSpeech, emitButlerEvent, pushState, executeHybridAction, injectToAntigravityChat }) {
  let hwVitals = null;
  let hwTimer = null;
  let lastAppCategory = '';
  let lastGlobalChatterAt = 0;
  const lastCatChatterAt = new Map();
  let lastTouchSpeechAt = 0;
  let hotHwStreak = 0;
  let busyHwStreak = 0;
  let lastHwAlertAt = 0;
  let continuousWorkStartAt = Date.now();
  let lastEyeRestAt = Date.now();
  let lastDuoBanterAt = 0;

  const maybeSpeak = (text, snap, opts = {}) => {
    if (!text) return;
    if (snap?.voiceActive) return;
    const cfg = typeof opts === 'boolean' ? { force: opts } : (opts || {});
    if (!cfg.force && typeof isTtsEnabled === 'function' && !isTtsEnabled()) return;
    if (typeof enqueueSpeech === 'function') enqueueSpeech(text, cfg);
  };

  const formatDuoLines = (lines = []) => lines
    .map((l) => `${l.persona === 'youkai' ? '🔮 Youkai' : '💠 Fairy'}: ${l.text}`)
    .join('\n');

  function triggerDuoBanter(category = 'idle', snap = {}, opts = {}) {
    const force = Boolean(opts?.force);
    const emit = opts?.emit !== false;
    const now = Date.now();
    if (!force && now - lastDuoBanterAt < 150_000) return null;
    lastDuoBanterAt = now;
    const lines = pickDuoScript(category, now);
    if (!lines.length) return null;
    const quip = formatDuoLines(lines);
    if (emit && typeof emitButlerEvent === 'function') {
      emitButlerEvent({
        kind: 'duo-banter',
        persona: lines[0].persona,
        mood: 'smug',
        quip,
        lines,
      });
    }
    const canSpeak = force || (typeof isTtsEnabled === 'function' && isTtsEnabled());
    if (canSpeak && !snap?.voiceActive) {
      for (const l of lines) {
        maybeSpeak(l.text, snap, { force, persona: l.persona, skipDuoReact: true });
      }
    }
    return { ok: true, kind: 'duo-banter', persona: lines[0].persona, mood: 'smug', quip, lines };
  }

  function onForegroundAppObserved(info, snap, phase = 'dock') {
    if (!info || phase !== 'dock') return;
    const cat = info.category || 'other';
    const prevCat = lastAppCategory;
    lastAppCategory = cat;
    if (cat === 'other' || cat === 'browser' || cat === 'antigravity') return;

    const prefs = butler.loadMemory().preferences;
    if (prefs.appBanter === false || snap?.voiceActive) return;
    if (cat === 'ai-web' && prefs.clipboardWatch) return;
    if (prevCat === cat && cat !== 'game' && cat !== 'ai-web') return;

    const now = Date.now();
    const policy = getChatterPolicy(prefs.chatterLevel, cat);
    const lastCatAt = lastCatChatterAt.get(cat) || 0;
    if (now - lastGlobalChatterAt < policy.globalCooldownMs) return;
    if (now - lastCatAt < policy.catCooldownMs) return;

    lastGlobalChatterAt = now;
    lastCatChatterAt.set(cat, now);
    const quipKey = cat === 'ai-web' ? 'aiWeb' : cat;
    const persona = prefs.activePersona || 'fairy';
    const quip = pickQuip(quipKey, now, persona);
    const mood = cat === 'game' ? 'smug' : cat === 'study' ? 'working' : cat === 'ai-web' ? 'smug' : 'comforting';

    if (typeof emitButlerEvent === 'function') {
      emitButlerEvent({
        kind: `app-${cat}`,
        persona,
        mood,
        quip,
        appLabel: info.label || info.appName,
        aiBrand: info.aiBrand || '',
      });
    }
    if (policy.speak) maybeSpeak(quip, snap, { persona, duoHint: cat });
  }

  function evaluateExtraAlerts(snap, phase = 'dock', now = Date.now()) {
    if (phase !== 'dock' || snap?.voiceActive) return null;
    const prefs = butler.loadMemory().preferences;

    if (prefs.duoMode && prefs.chatterLevel !== 'quiet') {
      const cooldownMs = prefs.chatterLevel === 'balanced' ? 360_000 : 180_000;
      if (now - lastDuoBanterAt >= cooldownMs && now - lastGlobalChatterAt >= 60_000) {
        const h = new Date(now).getHours();
        const appCat = lastAppCategory === 'game' ? 'game' : (lastAppCategory === 'ide' ? 'work' : '');
        const autoCat = (h >= 0 && h < 5) ? 'night' : (appCat || 'idle');
        const res = triggerDuoBanter(autoCat, snap, { force: false, emit: false });
        if (res) {
          return { kind: 'duo-banter', persona: res.persona, mood: res.mood, quip: res.quip, lines: res.lines };
        }
      }
    }
    return null;
  }

  async function executeCompanionAction(action, req = {}, snap = {}) {
    const prefs = butler.loadMemory().preferences;
    let persona = prefs.activePersona || 'fairy';

    if (action === 'set-duo-mode') {
      const next = req?.enabled === 'toggle' ? !Boolean(prefs.duoMode) : Boolean(req?.enabled);
      butler.updatePrefs({ duoMode: next });
      if (typeof pushState === 'function') pushState();
      if (next) {
        lastDuoBanterAt = Date.now();
        const opener = [
          { persona: 'fairy', text: 'Chế độ Song AI đã kích hoạt. Mọi chỉ số HDD đang trực tuyến.' },
          { persona: 'youkai', text: 'Cuối cùng cũng chịu chia màn hình rồi à, Fairy? Chào mừng Proxy.' },
        ];
        const quip = formatDuoLines(opener);
        if (req?.speak !== false && !snap?.voiceActive) {
          for (const l of opener) {
            maybeSpeak(l.text, snap, { persona: l.persona, skipDuoReact: true });
          }
        }
        return { ok: true, kind: 'duo-mode-changed', duoMode: true, persona: 'fairy', mood: 'smug', quip, lines: opener };
      }
      const quip = `— Đã tắt Chế độ Song AI, quay về chế độ đơn nhân vật ${persona === 'youkai' ? 'Youkai' : 'Fairy'}.`;
      return { ok: true, kind: 'duo-mode-changed', duoMode: false, persona, mood: 'idle', quip };
    }

    if (action === 'duo-banter') {
      const h = new Date().getHours();
      const defCat = (h >= 0 && h < 5) ? 'night' : (lastAppCategory === 'game' ? 'game' : 'idle');
      const cat = String(req?.category || defCat);
      const res = triggerDuoBanter(cat, snap, { force: req?.speak !== false, emit: false });
      if (!res) return { ok: false, mood: 'idle', quip: 'Chưa có kịch bản đối đáp phù hợp.' };
      if (typeof pushState === 'function') pushState();
      return res;
    }

    if (action === 'set-persona') {
      const target = req?.persona === 'toggle'
        ? (persona === 'fairy' ? 'youkai' : 'fairy')
        : (VALID_PERSONAS.includes(req?.persona) ? req.persona : 'fairy');
      butler.updatePrefs({ activePersona: target });
      persona = target;
      const quip = pickQuip('switchIn', Date.now(), target);
      if (typeof pushState === 'function') pushState();
      if (req?.speak !== false) maybeSpeak(quip, snap, { persona: target });
      return { ok: true, kind: 'persona-changed', persona: target, mood: 'smug', quip };
    }

    if (action === 'eye-interaction') {
      const targetPersona = VALID_PERSONAS.includes(req?.persona) ? req.persona : persona;
      const kind = String(req?.kind || 'poke');
      const count = Math.max(1, Number(req?.count) || 1);
      const now = Date.now();
      let quipKey = 'idle';
      let mood = 'smug';
      let chip = '';

      if (kind === 'pet') {
        quipKey = 'pet';
        mood = 'comforting';
        chip = 'DỊU DÀNG';
      } else if (kind === 'shake') {
        quipKey = 'shake';
        mood = 'alert';
        chip = 'CHÓNG MẶT';
      } else {
        quipKey = count >= 6 ? 'poke6' : 'poke3';
        mood = count >= 6 ? 'alert' : 'smug';
        chip = count >= 6 ? 'NỔI ĐÓA!' : `CHỌC ${count}x`;
      }

      const quip = pickQuip(quipKey, now, targetPersona);

      if (shouldSpeakForInteraction(prefs.chatterLevel, kind, count) && now - lastTouchSpeechAt > 3800) {
        lastTouchSpeechAt = now;
        maybeSpeak(quip, snap, { persona: targetPersona, duoHint: kind });
      }
      if (typeof pushState === 'function') pushState();
      return { ok: true, kind: `touch-${kind}`, persona: targetPersona, mood, quip, chip };
    }

    if (action === 'drop-payload') {
      const targetPersona = (req?.persona === 'youkai' || req?.persona === 'fairy') ? req.persona : persona;
      const prepared = prepareDroppedPayload({
        paths: req?.paths,
        text: req?.text,
        url: req?.url,
        imageUrl: req?.imageUrl,
        imageDataUrl: req?.imageDataUrl,
        videoUrl: req?.videoUrl,
        fromClipboard: Boolean(req?.fromClipboard),
      });
      if (prepared.kind === 'empty') {
        return { ok: false, persona: targetPersona, mood: 'idle', quip: 'Không đọc được dữ liệu vừa thả vào mắt, thưa Master.' };
      }

      const prefsNow = butler.loadMemory().preferences || {};
      const autoSend = typeof req?.autoSend === 'boolean' ? req.autoSend : Boolean(prefsNow.dropAutoSend);
      const injectRes = (typeof injectToAntigravityChat === 'function')
        ? await injectToAntigravityChat({
          ...prepared,
          autoSend,
          conversationId: req?.conversationId || snap?.conversationId || '',
        })
        : null;

      if (!injectRes || !injectRes.ok) {
        if (injectRes?.error === 'window_not_found') {
          return {
            ok: false,
            persona: targetPersona,
            mood: 'alert',
            quip: 'Không tìm thấy cửa sổ Antigravity đang mở để đưa nội dung vào thanh chat, Master.',
          };
        }
        return {
          ok: false,
          persona: targetPersona,
          mood: 'idle',
          quip: 'Không thể dán nội dung vừa thả sang thanh chat Antigravity.',
        };
      }

      const label = prepared.kind === 'clipboard'
        ? 'nội dung Clipboard'
        : (prepared.kind === 'image' || prepared.kind === 'web-image')
          ? (prepared.names ? prepared.names.join(', ') : 'hình ảnh')
          : prepared.kind === 'file'
            ? (prepared.names ? prepared.names.join(', ') : 'tệp')
            : prepared.kind === 'url'
              ? (prepared.url || 'liên kết')
              : `"${String(prepared.text || '').replace(/\s+/g, ' ').trim().slice(0, 120)}"`;

      const quip = targetPersona === 'youkai'
        ? (autoSend
          ? `— Xong! Đã tống thẳng ${label} vào Antigravity rồi đấy.`
          : `— Đã dán ${label} vào thanh chat Antigravity cho ngươi. Kiểm tra lại rồi bấm Enter đi.`)
        : (autoSend
          ? `— Ting~ Đã thả và gửi thẳng ${label} vào Antigravity cho Master.`
          : `— Ting~ Đã dán ${label} vào thanh chat Antigravity, mời ngài xem lại và bấm gửi.`);

      maybeSpeak(quip, snap, { persona: targetPersona, duoHint: 'drop' });
      if (typeof pushState === 'function') pushState();
      return {
        ok: true,
        kind: 'drop-payload',
        persona: targetPersona,
        autoSend,
        mood: autoSend ? 'working' : 'done',
        quip,
        chip: autoSend ? '+ĐÃ GỬI THẲNG' : '+ĐÃ DÁN VÀO CHAT',
      };
    }

    return null;
  }

  return {
    onForegroundAppObserved,
    evaluateExtraAlerts,
    executeCompanionAction,
  };
}

module.exports = {
  VALID_PERSONAS,
  VALID_CHATTER_LEVELS,
  FAIRY_QUIPS,
  PERSONA_QUIPS,
  DUO_SCRIPTS,
  DUO_REACTIONS,
  otherPersona,
  classifyDuoCategory,
  pickDuoReaction,
  pickDuoScript,
  pickQuip,
  getLocalDateKey,
  classifyForegroundApp,
  parseButlerCommand,
  getChatterPolicy,
  prepareDroppedPayload,
  shouldSpeakForInteraction,
  createPeerPairToken,
  createCompanionOrchestrator,
  createButlerCore,
};
