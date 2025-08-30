export async function POST(req: Request) {
  try {
    const text = await req.text();
    const payload = text ? JSON.parse(text) : null;
    // 简单打印，实际可推送到日志/监控系统
    console.log('[web-vitals]', payload);
  } catch (e) {
    // 忽略解析错误，避免打断 sendBeacon
  }
  return new Response(null, { status: 204 });
}

export function GET() {
  return new Response('Method Not Allowed', { status: 405 });
}

