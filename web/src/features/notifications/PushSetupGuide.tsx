import { useId, useState } from 'react';

type Browser = 'brave' | 'chrome' | 'edge' | 'firefox' | 'safari' | 'other';
type Platform = 'windows' | 'mac' | 'android' | 'ios' | 'other';

function deviceEnvironment(): { browser: Browser; platform: Platform } {
  const agent = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/i.test(agent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const platform = ios ? 'ios' : /Android/i.test(agent) ? 'android' : /Windows/i.test(agent) ? 'windows' : /Mac/i.test(agent) ? 'mac' : 'other';
  const brave = 'brave' in navigator;
  const browser = brave ? 'brave' : /Edg(?:e|A|iOS)?\//.test(agent) ? 'edge' : /Firefox\/|FxiOS\//.test(agent) ? 'firefox'
    : /OPR\/|Opera\/|SamsungBrowser\//.test(agent) ? 'other' : /Chrome\/|CriOS\//.test(agent) ? 'chrome' : /Safari\//.test(agent) ? 'safari' : 'other';
  return { browser, platform };
}

const browserGuides: Record<Browser, { name: string; instructions: string; url?: string }> = {
  brave: {
    name: 'Brave',
    instructions: 'Open the site controls beside the address bar → Site settings → Notifications → Allow for Lumina.',
    url: 'https://support.brave.com/hc/en-us/articles/360017989132-How-do-I-change-my-Privacy-Settings',
  },
  chrome: {
    name: 'Chrome',
    instructions: 'Open the site controls beside the address bar → Site settings → Notifications → Allow for Lumina.',
    url: 'https://support.google.com/chrome/answer/3220216',
  },
  edge: {
    name: 'Edge',
    instructions: 'Open View site information beside the address bar → Permissions for this site → Notifications → Allow for Lumina.',
    url: 'https://support.microsoft.com/en-us/edge/manage-website-notifications-in-microsoft-edge',
  },
  firefox: {
    name: 'Firefox',
    instructions: 'Open Page Info for Lumina → Permissions → Send Notifications. Clear Use Default if needed, then select Allow.',
    url: 'https://support.mozilla.org/en-US/kb/push-notifications-firefox',
  },
  safari: {
    name: 'Safari (Mac)',
    instructions: 'Open Safari → Settings → Websites → Notifications → select Allow for Lumina. Enable Allow websites to ask for permission if no prompt appears.',
    url: 'https://support.apple.com/guide/safari/customize-website-notifications-sfri40734/mac',
  },
  other: {
    name: 'Other browser',
    instructions: 'Open your browser’s site permissions, find Lumina and allow Notifications. Setting names may vary by browser.',
  },
};

const systemInstructions: Record<Platform, string> = {
  windows: 'Open Windows Settings → System → Notifications. Allow notifications and banners for your browser, and check Do not disturb.',
  mac: 'Open System Settings → Notifications. Allow alerts for your browser or the Lumina web app, and check Focus.',
  android: 'Open Android Settings → Notifications → App notifications. Allow notifications for your browser and check Do Not Disturb. Menu names may vary by phone.',
  ios: 'Open iPhone/iPad Settings → Notifications → Lumina. Enable Allow Notifications and banners, and check Focus.',
  other: 'Allow notifications for your browser in your device settings. Check Do Not Disturb or Focus and the notification center.',
};

export default function PushSetupGuide() {
  const [environment] = useState(deviceEnvironment);
  const [browser, setBrowser] = useState(environment.browser);
  const selectId = useId();
  const guide = browserGuides[browser];
  const blocked = typeof Notification !== 'undefined' && Notification.permission === 'denied';
  const ios = environment.platform === 'ios';

  return <section aria-label="Notification setup guide" className="mt-4 space-y-3 rounded-md bg-gray-50 p-3 text-sm text-gray-600">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-medium text-gray-800">Set up notifications on this device</h3>
      {!ios && <label htmlFor={selectId} className="flex flex-wrap items-center gap-2 text-xs">
        Your browser
        <select id={selectId} value={browser} onChange={event => setBrowser(event.target.value as Browser)} className="rounded-md border border-gray-300 bg-white px-2 py-1 text-sm text-gray-700">
          {Object.entries(browserGuides).map(([value, item]) => <option key={value} value={value}>{item.name}</option>)}
        </select>
      </label>}
    </div>
    <p>These permissions apply to <strong className="break-all text-gray-800">{window.location.origin}</strong> on this browser and device.</p>
    {blocked && <p className="rounded-md border border-amber-200 bg-amber-50 p-2 text-amber-900">Notifications are blocked for Lumina. Follow the settings steps below; the browser will not show another permission prompt until you allow notifications.</p>}
    {ios ? <ol className="list-decimal space-y-2 pl-5">
      <li>In Safari, open Lumina → Share → Add to Home Screen (iOS/iPadOS 16.4 or later).</li>
      <li>Open Lumina from its Home Screen icon, sign in and tap Enable on this device → Allow.</li>
      <li>If you previously blocked notifications, open Settings → Notifications → Lumina → Allow Notifications, then reopen Lumina from the Home Screen.</li>
    </ol> : <>
      {browser === 'brave' && <div className="rounded-md border border-amber-200 bg-amber-50 p-2 text-amber-900">
        <p className="font-medium">Brave: enable its push service first</p>
        <p className="mt-1">Paste <code className="break-all">brave://settings/privacy</code> into the address bar. Turn on <strong>Use Google services for push messaging</strong>, then restart Brave and return to Lumina.</p>
        <p className="mt-1 text-xs">This lets Brave connect to Google’s push service. Lumina cannot change this browser setting for you.</p>
      </div>}
      <ol className="list-decimal space-y-2 pl-5">
        <li>Click Enable on this device and choose Allow in the browser prompt. If no dialog appears, check the permission icon beside the address bar.</li>
        <li>If permission was blocked: {guide.instructions} Then reload Lumina and try Enable on this device again.</li>
        <li>After enabling, click Send test notification and wait a few seconds. Check your device’s notification center as well as banners.</li>
      </ol>
      {guide.url && <a href={guide.url} target="_blank" rel="noopener noreferrer" className="inline-block text-indigo-700 underline hover:text-indigo-900">Official browser instructions</a>}
    </>}
    <details className="border-t border-gray-200 pt-3">
      <summary className="cursor-pointer font-medium text-gray-800">Enabled, but no notification?</summary>
      <ul className="mt-2 list-disc space-y-2 pl-5">
        <li>{systemInstructions[environment.platform]}</li>
        {ios && <li>Tap Send test notification in the installed Lumina app and check Notification Center.</li>}
        <li>If registration still fails, check whether your network or VPN blocks the browser’s push service. On a managed device, ask your IT support to check its notification policy.</li>
        <li>Your notification inbox and bell remain available in Lumina even when device notifications are blocked.</li>
      </ul>
    </details>
  </section>;
}
