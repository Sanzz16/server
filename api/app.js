// Feed publik resmi untuk versi aplikasi, changelog, dan berita pengembangan Santrix.
const U = require('../lib/util');

module.exports = async (_req, res) => {
  try {
    const status = (await U.getJson('app:status')) || {};
    const changelog = (await U.getJson('app:changelog')) || { md: '', updatedAt: 0 };
    const savedAnnouncements = await U.getJson('app:announcements');
    const announcements = Array.isArray(savedAnnouncements) ? savedAnnouncements : [];
    const update = {
      enabled: false,
      versionName: '',
      versionCode: 0,
      message: '',
      downloadUrl: '',
      downloadArm64: '',
      downloadArm32: '',
      ...(status.update || {}),
    };
    // Public feed never exposes legacy maintenance/early-access controls.
    delete update.earlyAccessUrl;
    delete update.maintenance;
    const apkUrl = (value) => {
      if (typeof value !== 'string' || !value.trim()) return '';
      try {
        const u = new URL(value.trim());
        return u.protocol === 'https:' && !u.username && !u.password && /\.apk(?:$|[?#])/i.test(u.pathname) ? u.toString() : '';
      } catch (_) { return ''; }
    };
    update.downloadUrl = apkUrl(update.downloadUrl);
    update.downloadArm64 = apkUrl(update.downloadArm64);
    update.downloadArm32 = apkUrl(update.downloadArm32);
    if (update.enabled && !update.downloadUrl && !update.downloadArm64 && !update.downloadArm32) update.enabled = false;
    const news = announcements
      .filter((item) => item && !item.deletedAt && String(item.title || '').trim() && String(item.description || '').trim())
      .sort((a, b) => Number(b.createdAt || b.updatedAt || 0) - Number(a.createdAt || a.updatedAt || 0))
      .slice(0, 100)
      .map((item) => ({
        id: String(item.id || ''),
        Title: String(item.title || ''),
        Description: String(item.description || ''),
        ImageURL: [],
        Important: item.important === true,
        Author: String(item.author || item.createdBy || 'Santrix'),
        Date: Math.floor(Number(item.createdAt || item.updatedAt || 0) / 1000),
      }));

    U.send(res, 200, {
      ok: true,
      serverTime: Date.now(),
      update,
      changelog,
      news,
    });
  } catch (error) {
    U.fail(res, 500, 'Server error: ' + error.message);
  }
};
