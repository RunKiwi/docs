import {themes as prismThemes} from 'prism-react-renderer';
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';

// This runs in Node.js - Don't use client-side code here (browser APIs, JSX...)

const config: Config = {
  // "RunKiwi" rather than "Kiwi" in the site title: the bare word competes with
  // a fruit, a bird, a demonym and several unrelated companies, so brand-search
  // equity is only buildable on the term we actually own.
  title: 'RunKiwi Docs',
  tagline: 'Coding agents that run in infrastructure you control',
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
    image: 'img/runkiwi-social-card.png',
    metadata: [
      {name: 'twitter:card', content: 'summary_large_image'},
    ],
    colorMode: {
      respectPrefersColorScheme: true,
    },
    mermaid: {
      theme: {light: 'neutral', dark: 'dark'},
    },
    navbar: {
      title: 'RunKiwi',
      logo: {
        alt: 'RunKiwi logo',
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
            {label: 'Agentic Sessions', to: '/session-mode'},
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
