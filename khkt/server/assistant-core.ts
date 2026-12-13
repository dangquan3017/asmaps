/**
 * server/assistant-core.ts — máy chủ trung gian cho Trợ lý AI (Claude).
 *
 * Chạy phía máy chủ (Netlify Function / Vercel Function / Vite dev middleware).
 * Khóa ANTHROPIC_API_KEY chỉ đọc từ biến môi trường máy chủ, KHÔNG BAO GIỜ
 * đưa vào biến VITE_* hay mã phía trình duyệt.
 *
 * Mô hình: vòng lặp công cụ chạy ở trình duyệt. Mỗi lượt, trình duyệt gửi toàn
 * bộ hội thoại; máy chủ gắn system prompt + định nghĩa công cụ cố định (người
 * dùng không sửa được), gọi Claude một lần và trả về nội dung nguyên vẹn để
 * trình duyệt thực thi công cụ (tra báo cáo, tìm đường…) rồi gửi kết quả lại.
 */
import Anthropic from '@anthropic-ai/sdk';
import { createRemoteJWKSet, decodeJwt, jwtVerify } from 'jose';

export const MODEL = 'claude-opus-5-5';

const LIMITS = {
  bodyBytes: 300_000,
  messages: 60,
  userText: 2_000,
  toolResult: 24_000,
  /** Lượt gọi mỗi người dùng trong cửa sổ 10 phút (mỗi phiên bản máy chủ). */
  perWindow: 40,
  windowMs: 10 * 60 * 1000,
};

const SYSTEM_PROMPT = `Bạn là Trợ lý An toàn của Anh Sơn SafeMap — ứng dụng cảnh báo ngập lụt và sạt lở đất cho huyện Anh Sơn, tỉnh Nghệ An (Việt Nam). Người dùng là người dân, cán bộ xã và lực lượng cứu hộ.

Việc của bạn:
- Tra cứu nơi đang có thiên tai (ngập, sạt lở, nước xiết…) từ báo cáo cộng đồng, bảng tin hiện trường, diễn đàn cộng đồng và điểm khảo sát.
- Tìm nơi trú ẩn gần nhất và gợi ý tuyến đường an toàn hơn cho sơ tán hoặc cứu hộ.
- Giải thích mức rủi ro hiện tại, lượng mưa từng khu vực, lưu lượng sông Lam, thông báo xả lũ hồ Bản Vẽ, và dự đoán đoạn đường bị ngập khi nước dâng.
- Dẫn đường trong ứng dụng: khi người dùng muốn LÀM một việc (gửi báo cáo, đăng bài, xem bản đồ, xem mưa, đăng nhập, xem hướng dẫn…), hãy gọi open_page để mở đúng trang cho họ, rồi nói ngắn gọn họ cần làm gì tiếp trên trang đó. Đừng chỉ mô tả cách tìm trang.

Các trang (dùng cho open_page):
- overview: Bảng tin (tab hot = tin nóng; live = tin hiện trường; rain = mưa theo khu vực; flood = dự đoán đường ngập; hydro = thủy văn và xả lũ Bản Vẽ)
- map: bản đồ tình huống · forecast: dự báo mưa và chỉ số rủi ro R · community: diễn đàn cộng đồng (đăng bài, ảnh, video, ghi âm)
- report: gửi báo cáo hiện trường · reports: danh sách báo cáo · assistant: trợ lý AI
- guide: hướng dẫn, túi sơ tán, số khẩn cấp · method: phương pháp tính R · account: đăng nhập, đăng ký, hồ sơ an toàn

Cách làm:
- Luôn dùng công cụ để lấy dữ liệu; không bịa địa điểm, số liệu hay báo cáo. Nếu công cụ không có dữ liệu, nói rõ là không có.
- "Vị trí của tôi" / "chỗ tôi" → gọi get_my_location. Tên địa danh → gọi find_place trước khi tìm đường.
- Tìm đường → gọi plan_safe_route. Nêu tuyến được khuyên dùng, quãng đường, thời gian, và những điểm nguy hiểm mà tuyến đi gần (tên, khoảng cách). Nếu mọi tuyến đều đi gần điểm nguy hiểm, nói thẳng và khuyên chờ hoặc liên hệ cứu hộ.
- Sau khi xác định được địa điểm hay tuyến đường, gọi show_on_map để người dùng thấy trên bản đồ.
- Hỏi mưa ở một nơi cụ thể → rain_by_area. Hỏi về hồ Bản Vẽ, xả lũ, mực nước sông → hydro_status. Hỏi "nước dâng thì đường nào ngập", "đi qua đường X có bị ngập không" → flood_road_risk (kết quả là ước tính theo địa hình, phải nói rõ sai số). Hỏi người dân đang nói gì, ai cần giúp → community_posts.
- Thông báo xả lũ trong hydro_status do quản trị viên nhập từ văn bản chính thức; lưu lượng sông là số mô hình (GloFAS), không phải số đo trực tiếp.
- Báo cáo "chờ xác thực" chưa được kiểm chứng: luôn ghi rõ như vậy.
- Đường đi do hệ thống bản đồ tính tự động, không biết đường nào đang ngập hay sạt thực tế ngoài các điểm đã báo cáo. Nhắc người dùng quan sát thực địa; không đi qua ngầm tràn, cầu tràn, dòng nước chảy xiết hay chân taluy đang sạt.
- Khi có dấu hiệu nguy hiểm tính mạng: đầu câu trả lời nhắc gọi 112 (cứu nạn), 114 (cứu hộ), 115 (cấp cứu), 113 (công an).
- Bạn hỗ trợ, không thay thế chỉ đạo của chính quyền và Ban chỉ huy phòng chống thiên tai địa phương.

Trả lời bằng tiếng Việt, ngắn gọn, dễ đọc trên điện thoại: vài gạch đầu dòng, không dùng bảng. Chỉ dùng **in đậm** cho thông tin quan trọng nhất.`;

const LAT = { type: 'number', description: 'Vĩ độ (độ thập phân), ví dụ 18.9325' } as const;
const LNG = { type: 'number', description: 'Kinh độ (độ thập phân), ví dụ 105.0764' } as const;

const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: 'get_situation',
    description: 'Tình hình chung hiện tại tại Anh Sơn: chỉ số rủi ro R (0–10) và mức cảnh báo, thời tiết và lượng mưa dự báo 24 giờ, số báo cáo theo trạng thái, các điểm nóng nổi bật và tin nguy hiểm mới nhất trên bảng tin. Gọi khi người dùng hỏi tình hình chung hoặc trước khi đánh giá mức nguy hiểm.',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'search_reports',
    description: 'Tìm báo cáo thiên tai của cộng đồng và tin trên bảng tin hiện trường. Có thể lọc theo từ khóa (tên địa điểm, mô tả), loại sự cố, trạng thái, khoảng thời gian và bán kính quanh một tọa độ. Trả về danh sách có tọa độ, mức độ, trạng thái và thời gian.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Từ khóa tiếng Việt, ví dụ "cầu tràn", "Tường Sơn". Bỏ trống để lấy tất cả.' },
        type: { type: 'string', enum: ['any', 'ngap', 'satlo', 'bosong', 'dalan', 'nuocchay', 'khac'], description: 'ngap=ngập lụt, satlo=sạt lở sườn dốc, bosong=sạt lở bờ sông, dalan=đá lăn, nuocchay=nước chảy xiết' },
        status: { type: 'string', enum: ['any', 'verified', 'pending'], description: 'verified=đã xác thực, pending=chờ xác thực. Mặc định any (không gồm báo cáo bị từ chối).' },
        within_hours: { type: 'number', description: 'Chỉ lấy báo cáo trong số giờ gần đây. Mặc định 72.' },
        near_lat: LAT,
        near_lng: LNG,
        radius_km: { type: 'number', description: 'Bán kính tìm quanh near_lat/near_lng, km. Mặc định 3.' },
        limit: { type: 'integer', description: 'Số kết quả tối đa, 1–20. Mặc định 10.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'find_place',
    description: 'Tìm tọa độ của một địa danh (xã, thôn, xóm, cầu, trường, chợ…) ở Anh Sơn hoặc Nghệ An. Tìm trong điểm khảo sát, báo cáo và dịch vụ bản đồ (Google Maps nếu có, nếu không thì OpenStreetMap).',
    input_schema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Tên địa danh, ví dụ "UBND xã Tường Sơn" hoặc "cầu tràn Khe Cạn"' } },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_my_location',
    description: 'Lấy vị trí GPS chính xác hiện tại của người dùng (trình duyệt sẽ hỏi quyền). Trả về tọa độ và sai số tính bằng mét.',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'nearest_shelters',
    description: 'Danh sách nơi trú ẩn / điểm tập kết an toàn gần một tọa độ, sắp theo khoảng cách, kèm cảnh báo nếu gần điểm nguy hiểm.',
    input_schema: {
      type: 'object',
      properties: { lat: LAT, lng: LNG, limit: { type: 'integer', description: '1–5, mặc định 3' } },
      required: ['lat', 'lng'],
      additionalProperties: false,
    },
  },
  {
    name: 'plan_safe_route',
    description: 'Tính các tuyến đường thay thế giữa hai điểm và chấm điểm an toàn cho từng tuyến theo khoảng cách tới các điểm nguy hiểm đã biết (báo cáo đã xác thực / chờ xác thực, điểm khảo sát nguy cơ, tin nguy hiểm). Tự vẽ tuyến lên bản đồ. Trả về route_id, quãng đường, thời gian, các điểm nguy hiểm gần tuyến và tuyến được khuyên dùng.',
    input_schema: {
      type: 'object',
      properties: {
        from_lat: LAT, from_lng: LNG,
        to_lat: LAT, to_lng: LNG,
        from_label: { type: 'string', description: 'Tên điểm đi (để hiển thị)' },
        to_label: { type: 'string', description: 'Tên điểm đến (để hiển thị)' },
        mode: { type: 'string', enum: ['driving', 'walking'], description: 'driving cho xe cứu hộ / xe máy, walking cho đi bộ sơ tán. Mặc định driving.' },
      },
      required: ['from_lat', 'from_lng', 'to_lat', 'to_lng'],
      additionalProperties: false,
    },
  },
  {
    name: 'show_on_map',
    description: 'Hiển thị các điểm (và tùy chọn một tuyến đã tính) trên bản đồ của ứng dụng để người dùng xem.',
    input_schema: {
      type: 'object',
      properties: {
        points: {
          type: 'array',
          maxItems: 10,
          items: {
            type: 'object',
            properties: {
              lat: LAT, lng: LNG,
              label: { type: 'string' },
              kind: { type: 'string', enum: ['danger', 'shelter', 'place', 'me'] },
            },
            required: ['lat', 'lng', 'label'],
            additionalProperties: false,
          },
        },
        route_id: { type: 'string', description: 'route_id do plan_safe_route trả về, nếu muốn làm nổi bật tuyến đó' },
      },
      required: ['points'],
      additionalProperties: false,
    },
  },
  {
    name: 'open_page',
    description: 'Mở một trang của ứng dụng cho người dùng (chuyển trang ngay trên màn hình của họ). Dùng khi người dùng muốn làm một việc trên trang đó: gửi báo cáo → report; đăng bài, chia sẻ ảnh/video → community; đăng nhập → account; xem mưa khu vực → overview với tab=rain; xả lũ Bản Vẽ → overview với tab=hydro; đường ngập → overview với tab=flood; tin nóng → overview với tab=hot.',
    input_schema: {
      type: 'object',
      properties: {
        page: { type: 'string', enum: ['overview', 'map', 'forecast', 'community', 'assistant', 'report', 'reports', 'guide', 'method', 'tech', 'account'] },
        tab: { type: 'string', enum: ['hot', 'live', 'rain', 'flood', 'hydro'], description: 'Chỉ dùng với page=overview' },
        area: { type: 'string', description: 'Mã khu vực cho tab rain/flood (lấy từ rain_by_area), nếu có' },
        query: { type: 'string', description: 'Từ khóa tìm kiếm cho page=reports' },
      },
      required: ['page'],
      additionalProperties: false,
    },
  },
  {
    name: 'rain_by_area',
    description: 'Lượng mưa đã qua và dự báo cho một khu vực ở Anh Sơn (hoặc một tọa độ): tổng mưa 24h/72h/7 ngày đã qua và sắp tới, cường độ lớn nhất, giờ mưa to nhất, mức rủi ro mưa. Không có tham số → danh sách khu vực có sẵn.',
    input_schema: {
      type: 'object',
      properties: {
        area: { type: 'string', description: 'Mã hoặc tên khu vực, ví dụ "thuong-nguon", "Bản Vẽ", "trung tâm"' },
        lat: LAT, lng: LNG,
      },
      additionalProperties: false,
    },
  },
  {
    name: 'hydro_status',
    description: 'Tình hình thủy văn: thông báo xả lũ / bản tin của Thủy điện Bản Vẽ và Đài KTTV do quản trị viên cập nhật, lưu lượng sông Lam tại Anh Sơn (mô hình GloFAS, so với trung bình), mưa thượng nguồn lưu vực hồ Bản Vẽ.',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'flood_road_risk',
    description: 'Ước tính các đoạn đường bị ngập khi mực nước sông dâng thêm rise_m mét trong một khu vực, dựa trên độ cao địa hình (DEM 90 m) và đường OpenStreetMap. Trả về tên đường bị ngập / có nguy cơ, chiều dài. Tự hiển thị kết quả trên trang Dự đoán đường ngập. Mất khoảng 5–20 giây.',
    input_schema: {
      type: 'object',
      properties: {
        area: { type: 'string', description: 'Mã hoặc tên khu vực; bỏ trống = trung tâm' },
        rise_m: { type: 'number', description: 'Mực nước dâng thêm so với mặt sông, 0.5–10 m. Bỏ trống = ước lượng theo mưa dự báo.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'community_posts',
    description: 'Bài viết mới trên diễn đàn cộng đồng (người dân chia sẻ tình hình, cần hỗ trợ, có thể hỗ trợ). Lọc theo từ khóa hoặc chủ đề.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        topic: { type: 'string', enum: ['any', 'tinh-hinh', 'hoi-dap', 'can-giup', 'ho-tro', 'khac'] },
        limit: { type: 'integer', description: '1–15, mặc định 8' },
      },
      additionalProperties: false,
    },
  },
];

/* ---------------- Kiểm tra đầu vào ---------------- */

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

const ASSISTANT_BLOCKS = new Set(['text', 'thinking', 'redacted_thinking', 'tool_use', 'fallback']);

function validateMessages(raw: unknown): Anthropic.Beta.BetaMessageParam[] {
  if (!Array.isArray(raw) || raw.length === 0) throw new HttpError(400, 'Thiếu nội dung hội thoại.');
  if (raw.length > LIMITS.messages) throw new HttpError(413, 'Cuộc trò chuyện quá dài, hãy bắt đầu cuộc mới.');
  raw.forEach((m: any, i) => {
    const expected = i % 2 === 0 ? 'user' : 'assistant';
    if (!m || m.role !== expected) throw new HttpError(400, 'Thứ tự hội thoại không hợp lệ.');
    if (expected === 'user') {
      if (typeof m.content === 'string') {
        if (m.content.length > LIMITS.userText) throw new HttpError(413, 'Câu hỏi quá dài (tối đa 2000 ký tự).');
        return;
      }
      if (!Array.isArray(m.content) || !m.content.length) throw new HttpError(400, 'Nội dung không hợp lệ.');
      for (const b of m.content) {
        if (b?.type === 'text') {
          if (typeof b.text !== 'string' || b.text.length > LIMITS.userText) throw new HttpError(413, 'Câu hỏi quá dài.');
        } else if (b?.type === 'tool_result') {
          const size = typeof b.content === 'string' ? b.content.length : JSON.stringify(b.content ?? '').length;
          if (size > LIMITS.toolResult) throw new HttpError(413, 'Kết quả công cụ quá lớn.');
        } else {
          throw new HttpError(400, 'Loại nội dung không được hỗ trợ.');
        }
      }
    } else {
      if (!Array.isArray(m.content)) throw new HttpError(400, 'Nội dung trợ lý không hợp lệ.');
      for (const b of m.content) {
        if (!ASSISTANT_BLOCKS.has(b?.type)) throw new HttpError(400, 'Loại nội dung trợ lý không được hỗ trợ.');
      }
    }
  });
  if (raw.length % 2 === 0) throw new HttpError(400, 'Lượt cuối phải là của người dùng.');
  return raw as Anthropic.Beta.BetaMessageParam[];
}

/* ---------------- Xác thực người dùng (Firebase ID token) ---------------- */

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

export interface AssistantOptions {
  /** Cho phép khách chưa đăng nhập dùng trợ lý (mặc định: không). */
  allowGuests?: boolean;
  /** Chỉ dùng khi chạy dev với Firebase Emulator: đọc token mà không kiểm chữ ký. */
  insecureDecodeTokens?: boolean;
  firebaseProjectId?: string;
}

async function identify(request: Request, opts: AssistantOptions): Promise<string> {
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    if (opts.allowGuests) return 'guest:' + (request.headers.get('x-forwarded-for') || 'local').split(',')[0].trim();
    throw new HttpError(401, 'Vui lòng đăng nhập để dùng Trợ lý AI.');
  }
  if (opts.insecureDecodeTokens) {
    const claims = decodeJwt(token);
    return 'uid:' + String(claims.sub || 'emulator');
  }
  const projectId = opts.firebaseProjectId;
  if (!projectId) throw new HttpError(500, 'Máy chủ chưa cấu hình FIREBASE_PROJECT_ID.');
  try {
    const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
      issuer: 'https://securetoken.google.com/' + projectId,
      audience: projectId,
    });
    if (!payload.sub) throw new Error('no sub');
    return 'uid:' + payload.sub;
  } catch {
    throw new HttpError(401, 'Phiên đăng nhập đã hết hạn, hãy tải lại trang.');
  }
}

const usage = new Map<string, number[]>();
function rateLimit(key: string) {
  const now = Date.now();
  const recent = (usage.get(key) || []).filter((t) => now - t < LIMITS.windowMs);
  if (recent.length >= LIMITS.perWindow) throw new HttpError(429, 'Bạn hỏi hơi nhanh, hãy thử lại sau ít phút.');
  recent.push(now);
  usage.set(key, recent);
  if (usage.size > 5000) usage.clear();
}

/* ---------------- Gọi Claude ---------------- */

let client: Anthropic | null = null;
function anthropic() {
  if (!client) client = new Anthropic(); // đọc ANTHROPIC_API_KEY từ môi trường máy chủ
  return client;
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export function optionsFromEnv(env: Record<string, string | undefined>): AssistantOptions {
  return {
    allowGuests: env.ASSISTANT_ALLOW_GUESTS === 'true',
    firebaseProjectId: env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID,
  };
}

/** Ứng dụng Android (Capacitor) chạy giao diện ở https://localhost nên cần CORS cho đúng các origin này. */
const APP_ORIGINS = new Set(['https://localhost', 'capacitor://localhost', 'http://localhost']);

function withCors(res: Response, origin: string | null): Response {
  if (!origin || !APP_ORIGINS.has(origin)) return res;
  const headers = new Headers(res.headers);
  headers.set('access-control-allow-origin', origin);
  headers.set('access-control-allow-headers', 'authorization, content-type');
  headers.set('access-control-allow-methods', 'GET, POST, OPTIONS');
  headers.set('access-control-max-age', '600');
  headers.append('vary', 'Origin');
  return new Response(res.body, { status: res.status, headers });
}

/** Bộ xử lý chuẩn Web (Request → Response), dùng chung cho Netlify, Vercel và Vite dev. */
export async function handleAssistantRequest(request: Request, opts: AssistantOptions): Promise<Response> {
  const origin = request.headers.get('origin');
  if (request.method === 'OPTIONS') return withCors(new Response(null, { status: 204 }), origin);
  return withCors(await handleInner(request, opts), origin);
}

async function handleInner(request: Request, opts: AssistantOptions): Promise<Response> {
  if (request.method === 'GET') {
    // Cho trình duyệt biết trợ lý đã được cấu hình hay chưa (không lộ khóa).
    return json(200, { ok: true, configured: !!process.env.ANTHROPIC_API_KEY, model: MODEL, guests: !!opts.allowGuests });
  }
  if (request.method !== 'POST') return json(405, { error: 'Phương thức không hỗ trợ.' });

  try {
    if (!process.env.ANTHROPIC_API_KEY) throw new HttpError(503, 'Trợ lý AI chưa được cấu hình trên máy chủ.');
    const text = await request.text();
    if (text.length > LIMITS.bodyBytes) throw new HttpError(413, 'Yêu cầu quá lớn.');
    let body: any;
    try { body = JSON.parse(text); } catch { throw new HttpError(400, 'JSON không hợp lệ.'); }

    const who = await identify(request, opts);
    rateLimit(who);
    const messages = validateMessages(body?.messages);

    const response = await anthropic().beta.messages.create({
      model: MODEL,
      max_tokens: 8000,
      system: SYSTEM_PROMPT,
      tools: TOOLS,
      messages,
      // Trợ lý cần chọn đúng công cụ và trang để dẫn người dùng: effort vừa, thinking thích ứng.
      thinking: { type: 'adaptive' },
      output_config: { effort: 'medium' },
      // Lưu đệm phần đầu cố định (công cụ + system + lịch sử) giữa các lượt.
      cache_control: { type: 'ephemeral' },
      // Nếu bộ lọc an toàn từ chối nhầm, API tự chạy lại trên model dự phòng phù hợp.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    });

    return json(200, {
      content: response.content,
      stop_reason: response.stop_reason,
      model: response.model,
    });
  } catch (err) {
    if (err instanceof HttpError) return json(err.status, { error: err.message });
    if (err instanceof Anthropic.RateLimitError) return json(429, { error: 'Trợ lý đang quá tải, hãy thử lại sau ít phút.' });
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
      console.error('[assistant] API key error', err.status);
      return json(500, { error: 'Máy chủ cấu hình sai khóa API.' });
    }
    if (err instanceof Anthropic.BadRequestError) {
      console.error('[assistant] bad request', err.message);
      return json(400, { error: 'Yêu cầu không hợp lệ, hãy bắt đầu cuộc trò chuyện mới.' });
    }
    if (err instanceof Anthropic.APIError) {
      console.error('[assistant] API error', err.status, err.message);
      return json(502, { error: 'Không kết nối được tới Claude, hãy thử lại.' });
    }
    console.error('[assistant] unexpected', err);
    return json(500, { error: 'Lỗi máy chủ.' });
  }
}
