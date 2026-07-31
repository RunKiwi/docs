import type {SidebarsConfig} from '@docusaurus/plugin-content-docs';

// Explicit, sidebar-ordered documentation for Kiwi.
const sidebars: SidebarsConfig = {
  docsSidebar: [
    'introduction',
    'architecture',
    'planner',
    'dags',
    'control-plane',
    'data-plane',
    'models',
    'sandbox',
    'security',
    'tiers',
    'observability',
  ],
};

export default sidebars;
