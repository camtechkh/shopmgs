// Tiny user-agent parser: browser / OS / device (no dependency)
export function parseUA(ua: string): { browser: string; os: string; device: string } {
  ua = ua || '';
  const v = (re: RegExp) => (ua.match(re)?.[1] || '').split('.')[0];
  let browser = ua ? 'ផ្សេងៗ' : '';
  if (/Edg(?:e|A|iOS)?\//.test(ua)) browser = 'Edge ' + v(/Edg(?:e|A|iOS)?\/([\d.]+)/);
  else if (/OPR\/|Opera/.test(ua)) browser = 'Opera ' + v(/OPR\/([\d.]+)/);
  else if (/SamsungBrowser/.test(ua)) browser = 'Samsung Internet ' + v(/SamsungBrowser\/([\d.]+)/);
  else if (/FBAN|FBAV/.test(ua)) browser = 'Facebook App';
  else if (/Instagram/.test(ua)) browser = 'Instagram App';
  else if (/Telegram/i.test(ua)) browser = 'Telegram';
  else if (/Firefox\/|FxiOS\//.test(ua)) browser = 'Firefox ' + v(/(?:Firefox|FxiOS)\/([\d.]+)/);
  else if (/CriOS\/|Chrome\//.test(ua)) browser = 'Chrome ' + v(/(?:CriOS|Chrome)\/([\d.]+)/);
  else if (/Safari\//.test(ua)) browser = 'Safari ' + v(/Version\/([\d.]+)/);
  else if (/curl|node|python|axios|postman/i.test(ua)) browser = 'API tool';
  let os = '';
  if (/Windows NT 1[01]/.test(ua)) os = 'Windows 10/11';
  else if (/Windows NT 6\.3/.test(ua)) os = 'Windows 8.1';
  else if (/Windows NT 6\.[12]/.test(ua)) os = 'Windows 7';
  else if (/Windows/.test(ua)) os = 'Windows';
  else if (/Android/.test(ua)) os = 'Android ' + v(/Android ([\d.]+)/);
  else if (/iPhone|iPad|iPod/.test(ua)) os = 'iOS ' + (ua.match(/OS ([\d_]+)/)?.[1] || '').split('_')[0];
  else if (/Mac OS X/.test(ua)) os = 'macOS';
  else if (/CrOS/.test(ua)) os = 'ChromeOS';
  else if (/Linux/.test(ua)) os = 'Linux';
  let device = ua ? 'កុំព្យូទ័រ' : '';
  if (/iPad|Tablet/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua))) device = 'ថេប្លេត';
  else if (/Mobi|iPhone|Android/.test(ua)) device = 'ទូរស័ព្ទ';
  const model = ua.match(/Android[^;)]*;\s*([^;)]+?)(?:\sBuild|\))/)?.[1];
  if (model && !/^(K|Linux|U)$/.test(model.trim())) device += ' (' + model.trim().slice(0, 30) + ')';
  else if (/iPhone/.test(ua)) device += ' (iPhone)';
  else if (/iPad/.test(ua)) device += ' (iPad)';
  return { browser: browser.trim(), os: os.trim(), device };
}
