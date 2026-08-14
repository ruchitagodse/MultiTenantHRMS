import { describe, expect, it } from 'vitest';
import { classifyDevice } from '@/modules/auth-session/device-classification';

const headers = (values: Record<string, string>) =>
  new Headers(Object.entries(values));

describe('classifyDevice', () => {
  it('classifies a normal Windows laptop as a computer', () => {
    expect(
      classifyDevice(
        headers({
          'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
          'sec-ch-ua-mobile': '?0',
          'sec-ch-ua-platform': '"Windows"'
        }),
        {
          screenWidth: 1536,
          screenHeight: 864,
          maxTouchPoints: 0,
          devicePixelRatio: 1.25,
          platform: 'Win32'
        }
      )
    ).toMatchObject({ deviceClass: 'computer' });
  });

  it('classifies a scaled 1280 by 720 Windows laptop as a computer', () => {
    expect(
      classifyDevice(
        headers({
          'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
          'sec-ch-ua-mobile': '?0',
          'sec-ch-ua-platform': '"Windows"'
        }),
        {
          screenWidth: 1280,
          screenHeight: 720,
          devicePixelRatio: 1.5,
          maxTouchPoints: 0,
          orientation: 'landscape-primary',
          platform: 'Windows'
        }
      )
    ).toMatchObject({
      deviceClass: 'computer',
      reasons: expect.arrayContaining(['explicit_computer_platform'])
    });
  });

  it('allows a computer-sized Windows touchscreen laptop', () => {
    expect(
      classifyDevice(
        headers({
          'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
          'sec-ch-ua-mobile': '?0'
        }),
        {
          screenWidth: 1920,
          screenHeight: 1080,
          maxTouchPoints: 10,
          platform: 'Win32'
        }
      )
    ).toMatchObject({ deviceClass: 'computer' });
  });

  it('classifies a normal Android phone as a phone', () => {
    expect(
      classifyDevice(
        headers({
          'user-agent': 'Mozilla/5.0 (Linux; Android 15; Pixel 9) Mobile',
          'sec-ch-ua-mobile': '?1',
          'sec-ch-ua-platform': '"Android"'
        }),
        {
          screenWidth: 412,
          screenHeight: 915,
          maxTouchPoints: 5,
          platform: 'Linux armv8l'
        }
      )
    ).toMatchObject({ deviceClass: 'phone' });
  });

  it('treats desktop-mode phone signals as conflicting', () => {
    expect(
      classifyDevice(
        headers({
          'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36',
          'sec-ch-ua-mobile': '?0',
          'sec-ch-ua-platform': '"Linux"'
        }),
        {
          screenWidth: 412,
          screenHeight: 915,
          maxTouchPoints: 5,
          platform: 'Linux x86_64'
        }
      )
    ).toMatchObject({
      deviceClass: 'conflicting',
      reasons: expect.arrayContaining(['desktop_mobile_conflict'])
    });
  });

  it('classifies desktop-mode iPad signals as a tablet', () => {
    expect(
      classifyDevice(
        headers({
          'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)',
          'sec-ch-ua-mobile': '?0',
          'sec-ch-ua-platform': '"macOS"'
        }),
        {
          screenWidth: 1024,
          screenHeight: 1366,
          maxTouchPoints: 5,
          platform: 'MacIntel'
        }
      )
    ).toMatchObject({ deviceClass: 'tablet' });
  });

  it('returns unknown when computer evidence is insufficient', () => {
    expect(classifyDevice(headers({}), null)).toMatchObject({
      deviceClass: 'unknown'
    });
  });
});
