import * as migration_20260813_200407_initial from './20260813_200407_initial';
import * as migration_20260814_145958_site_essentials from './20260814_145958_site_essentials';
import * as migration_20260815_141505_alternate_locales from './20260815_141505_alternate_locales';
import * as migration_20260815_174453_redirects from './20260815_174453_redirects';
import * as migration_20260926_131225_commerce from './20260926_131225_commerce';

export const migrations = [
  {
    up: migration_20260813_200407_initial.up,
    down: migration_20260813_200407_initial.down,
    name: '20260813_200407_initial',
  },
  {
    up: migration_20260814_145958_site_essentials.up,
    down: migration_20260814_145958_site_essentials.down,
    name: '20260814_145958_site_essentials',
  },
  {
    up: migration_20260815_141505_alternate_locales.up,
    down: migration_20260815_141505_alternate_locales.down,
    name: '20260815_141505_alternate_locales',
  },
  {
    up: migration_20260815_174453_redirects.up,
    down: migration_20260815_174453_redirects.down,
    name: '20260815_174453_redirects',
  },
  {
    up: migration_20260926_131225_commerce.up,
    down: migration_20260926_131225_commerce.down,
    name: '20260926_131225_commerce'
  },
];
