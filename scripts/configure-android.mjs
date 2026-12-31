import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = path.join(root, 'android', 'app');
const main = path.join(app, 'src', 'main');
const res = path.join(main, 'res');
const kit = path.join(root, 'resources', 'android');
const APP_ID = 'com.hskeane.app';
const APP_NAME = 'HSKeane';

const { version } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const versionCode = Number.parseInt(process.env.HSKEANE_BUILD_NUMBER ?? '1', 10) || 1;

if (!existsSync(path.join(app, 'build.gradle'))) {
  console.error('[android] android/app/build.gradle is missing. Run "npx cap add android" first.');
  process.exit(1);
}

const xml = (body) => `<?xml version="1.0" encoding="utf-8"?>\n${body}\n`;

async function put(file, content) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content);
}

async function edit(file, change) {
  const before = await readFile(file, 'utf8');
  const after = change(before);
  if (after !== before) await writeFile(file, after);
}

function replaceOnce(source, pattern, replacement, what) {
  if (!pattern.test(source)) throw new Error(`Could not find ${what}. The Capacitor Android template may have changed.`);
  return source.replace(pattern, replacement);
}

for (const entry of await readdir(res)) {
  if (entry.startsWith('drawable')) await rm(path.join(res, entry, 'splash.png'), { force: true });
}
await rm(path.join(res, 'drawable', 'ic_launcher_background.xml'), { force: true });
await rm(path.join(res, 'drawable-v24', 'ic_launcher_foreground.xml'), { force: true });
await cp(path.join(kit, 'res'), res, { recursive: true });

const adaptiveIcon = xml(`<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
    <monochrome android:drawable="@mipmap/ic_launcher_monochrome" />
</adaptive-icon>`);
await put(path.join(res, 'mipmap-anydpi-v26', 'ic_launcher.xml'), adaptiveIcon);
await put(path.join(res, 'mipmap-anydpi-v26', 'ic_launcher_round.xml'), adaptiveIcon);

await put(
  path.join(res, 'values', 'ic_launcher_background.xml'),
  xml(`<resources>
    <color name="ic_launcher_background">#F4EFE6</color>
</resources>`),
);
await put(
  path.join(res, 'values', 'hskeane_colors.xml'),
  xml(`<resources>
    <color name="hskeane_paper">#FAF7F2</color>
    <color name="hskeane_paper_dark">#191816</color>
    <color name="hskeane_jade">#2B6A5B</color>
</resources>`),
);
await put(
  path.join(res, 'values', 'strings.xml'),
  xml(`<resources>
    <string name="app_name">${APP_NAME}</string>
    <string name="title_activity_main">${APP_NAME}</string>
    <string name="package_name">${APP_ID}</string>
    <string name="custom_url_scheme">${APP_ID}</string>
</resources>`),
);
await put(
  path.join(res, 'values', 'styles.xml'),
  xml(`<resources>
    <style name="AppTheme" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="colorPrimary">@color/hskeane_jade</item>
        <item name="colorPrimaryDark">@color/hskeane_paper</item>
        <item name="colorAccent">@color/hskeane_jade</item>
    </style>

    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="colorPrimary">@color/hskeane_jade</item>
        <item name="colorAccent">@color/hskeane_jade</item>
        <item name="android:windowBackground">@color/hskeane_paper</item>
        <item name="android:statusBarColor">@color/hskeane_paper</item>
    </style>

    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="windowSplashScreenBackground">@color/hskeane_paper</item>
        <item name="windowSplashScreenAnimatedIcon">@drawable/ic_splash</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
    </style>
</resources>`),
);

const javaDir = path.join(main, 'java', ...APP_ID.split('.'));
await mkdir(javaDir, { recursive: true });
await cp(path.join(kit, 'java'), javaDir, { recursive: true });

await cp(path.join(kit, 'hskeane-debug.keystore'), path.join(app, 'hskeane-debug.keystore'));
await edit(path.join(app, 'build.gradle'), (source) => {
  let next = replaceOnce(source, /versionCode \d+/, `versionCode ${versionCode}`, 'versionCode');
  next = replaceOnce(next, /versionName "[^"]*"/, `versionName "${version}"`, 'versionName');
  if (!next.includes('hskeane-debug.keystore')) {
    next = replaceOnce(
      next,
      /\n {4}buildTypes \{/,
      `
    signingConfigs {
        debug {
            storeFile file('hskeane-debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {`,
      'the buildTypes block',
    );
  }
  return next;
});

await edit(path.join(root, 'android', 'gradle.properties'), (source) => source.replace(/org\.gradle\.jvmargs=.*/, 'org.gradle.jvmargs=-Xmx3g -Dfile.encoding=UTF-8'));

await edit(path.join(main, 'AndroidManifest.xml'), (source) =>
  source.includes('android:screenOrientation')
    ? source
    : replaceOnce(source, /android:launchMode="singleTask"/, 'android:launchMode="singleTask"\n            android:screenOrientation="portrait"', 'the main activity'),
);

console.log(`[android] ${APP_NAME} ${version} (build ${versionCode}) configured`);
