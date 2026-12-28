import type {SidebarsConfig} from '@docusaurus/plugin-content-docs';

/**
 * Creating a sidebar enables you to:
 - create an ordered group of docs
 - render a sidebar for each doc of that group
 - provide next/previous navigation

 The sidebars can be generated from the filesystem, or explicitly defined here.

 Create as many sidebars as you want.
 */
const sidebars: SidebarsConfig = {
  tutorialSidebar: [
    {
      type: 'doc',
      id: 'index',
      label: 'Welcome to BAS',
    },
    {
      type: 'doc',
      id: 'quick_start',
      label: 'Quick Start',
    },
    {
      type: 'category',
      label: 'Core Concepts',
      items: [
        'core_concept/schema',
        'core_concept/composability',
        'core_concept/ownership&access_control',
        'core_concept/delegating',
        'core_concept/attestation',
        'core_concept/onchain_vs_offchain',
        'core_concept/resolver',
        'core_concept/revocation',
      ],
    },
    {
      type: 'category',
      label: 'Tutorials',
      items: [
        'tutorials/create_schema',
        'tutorials/make_attestation',
        'tutorials/attestation_in_gf',
        'tutorials/delegate',
        'tutorials/reference_attestation',
        'tutorials/resolver',
        'tutorials/revoke',
        'tutorials/special_attestations',
      ],
    },
    {
      type: 'category',
      label: 'Explorer',
      items: [
        'explorer/overview',
        'explorer/schema',
        'explorer/attestation',
      ],
    },
    {
      type: 'category',
      label: 'BNB Passport',
      items: [
        'bnb_passport/introduction',
        'bnb_passport/interface',
        'bnb_passport/sdk',
      ],
    },
    {
      type: 'category',
      label: 'ERC-8004 & Agents',
      items: [
        'erc8004/overview',
        'erc8004/contracts',
        'erc8004/python_sdk',
        'erc8004/agent_evaluation',
      ],
    },
    {
      type: 'category',
      label: 'BAS Credit',
      items: [
        'credit/overview',
        'credit/concepts',
        'credit/quick_start',
        'credit/agentic_wallet',
        'credit/owner_web',
        'credit/check_an_agent',
        'credit/agent_tools',
        'credit/api',
        'credit/contracts',
      ],
    },
    {
      type: 'category',
      label: 'BAS Guard',
      items: [
        'bas_guard/overview',
        'bas_guard/install',
        'bas_guard/usage',
      ],
    },
    {
      type: 'category',
      label: 'Manage Attestation in Greenfield',
      items: [
        'manage attestation in greenfield on BNB Chain/manage_attestation_in_gf_on_bascan',
        'manage attestation in greenfield on BNB Chain/manage_attestation_in_gf_on_contract',
      ],
    },
    {
      type: 'category',
      label: 'SDK',
      items: [
        'sdk/js',
        'sdk/go',
      ],
    },
    {
      type: 'category',
      label: 'Use Cases',
      items: [
        'use_case/license',
        'use_case/voting',
      ],
    },
    {
      type: 'doc',
      id: 'graphql',
      label: 'GraphQL',
    },
  ],
};

export default sidebars;
