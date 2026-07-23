import {themes as prismThemes} from 'prism-react-renderer';
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';

// This runs in Node.js - Don't use client-side code here (browser APIs, JSX...)

const config: Config = {
  title: 'Kiwi Docs',
  tagline: 'Turn a task into a swarm of coding agents that fix your code and open a PR',
  favicon: 'img/favicon.ico',

  future: {
    v4: true,
  },

  url: 'https://docs.runkiwi.dev',
  baseUrl: '/',

  organizationName: 'RunKiwi',
  projectName: 'docs',

  onBrokenLinks: 'throw',

  markdown: {
    mermaid: true,
    hooks: {
      onBrokenMarkdownLinks: 'warn',
    },
  },

  themes: ['@docusaurus/theme-mermaid'],

  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
  },

  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.ts',
          routeBasePath: '/',
          editUrl: 'https://github.com/RunKiwi/docs/tree/main/',
        },
        blog: false,
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Preset.Options,
    ],
  ],

  themeConfig: {
    image: 'img/docusaurus-social-card.jpg',
    colorMode: {
      respectPrefersColorScheme: true,
    },
    mermaid: {
      theme: {light: 'neutral', dark: 'dark'},
    },
    navbar: {
      title: 'Kiwi',
      logo: {
        alt: 'Kiwi Logo',
        src: 'img/logo.svg',
      },
      items: [
        {
          type: 'docSidebar',
          sidebarId: 'docsSidebar',
          position: 'left',
          label: 'Docs',
        },
        {
          href: 'https://app.runkiwi.dev',
          label: 'Dashboard',
          position: 'right',
        },
        {
          href: 'https://github.com/RunKiwi/kiwi',
          label: 'GitHub',
          position: 'right',
        },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: 'Docs',
          items: [
            {label: 'Introduction', to: '/'},
            {label: 'Architecture', to: '/architecture'},
            {label: 'DAGs', to: '/dags'},
          ],
        },
        {
          title: 'Product',
          items: [
            {label: 'Dashboard', href: 'https://app.runkiwi.dev'},
            {label: 'Website', href: 'https://runkiwi.dev'},
          ],
        },
        {
          title: 'More',
          items: [
            {label: 'GitHub', href: 'https://github.com/RunKiwi/kiwi'},
          ],
        },
      ],
      copyright: `Copyright © ${new Date().getFullYear()} RunKiwi. Built with Docusaurus.`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
      additionalLanguages: ['bash', 'go', 'json'],
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
