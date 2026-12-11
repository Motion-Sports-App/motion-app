import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const shortUrl = req.nextUrl.searchParams.get('url');
  if (!shortUrl) {
    return NextResponse.json({ error: 'Missing url' }, { status: 400 });
  }

  try {
    const response = await fetch(shortUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0',
      },
    });
    const finalUrl = response.url;

    const bangMatch = finalUrl.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
    if (bangMatch) {
      return NextResponse.json({
        lat: parseFloat(bangMatch[1]),
        lng: parseFloat(bangMatch[2]),
        finalUrl,
      });
    }

    const atMatch = finalUrl.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (atMatch) {
      return NextResponse.json({
        lat: parseFloat(atMatch[1]),
        lng: parseFloat(atMatch[2]),
        finalUrl,
      });
    }

    return NextResponse.json({ finalUrl }, { status: 200 });
  } catch {
    return NextResponse.json({ error: 'Failed to resolve URL' }, { status: 500 });
  }
}