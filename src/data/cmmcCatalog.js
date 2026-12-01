export const CMMC_DEMO_TEMPLATES = [
  {
    chainId: 'chain-ac-3-1-1-rbac',
    control: {
      id: 'AC.L2-3.1.1',
      framework: 'CMMC 2.0 L2',
      family: 'Access Control',
      title: 'Authorized Access Control',
      requirement:
        'Limit system access to authorized users, processes acting on behalf of authorized users, and devices.'
    },
    policy: {
      code: 'SEC-POL-01',
      title: 'SEC-POL-01: Access Control and Privilege Review Policy',
      summary: 'Requires Security Lead sign-off before changing role or token authorization boundaries.',
      htmlBody:
        '<h2>SEC-POL-01: Access Control and Privilege Review Policy</h2>' +
        '<p><strong>Mapped Control:</strong> CMMC 2.0 AC.L2-3.1.1 (Authorized Access Control)</p>' +
        '<p>Production changes affecting authentication, role-based access control (RBAC), or token scopes require a recorded Security Lead sign-off before release.</p>' +
        '<ul><li>Verify least-privilege role boundaries before merge.</li><li>Record approver identity and timestamp on the linked Jira work item.</li></ul>'
    },
    workItem: {
      summary: 'Enforce RBAC checks on admin token endpoint',
      description:
        'Restricts admin token issuance to explicitly provisioned security roles under SEC-POL-01 (CMMC AC.L2-3.1.1).',
      labels: ['auditpulse-demo', 'cmmc-ac-3-1-1', 'security-gate']
    },
    initialStatus: 'drift',
    initialDriftReason: 'Updated without Security Lead Sign-Off (SEC-POL-01, AC.L2-3.1.1).',
    requiredGate: 'Security Lead Sign-Off'
  },
  {
    chainId: 'chain-ac-3-1-1-scopes',
    control: {
      id: 'AC.L2-3.1.1',
      framework: 'CMMC 2.0 L2',
      family: 'Access Control',
      title: 'Authorized Access Control',
      requirement:
        'Limit system access to authorized users, processes acting on behalf of authorized users, and devices.'
    },
    policy: {
      code: 'SEC-POL-01',
      title: 'SEC-POL-01: Access Control and Privilege Review Policy',
      summary: 'Requires Security Lead sign-off before changing role or token authorization boundaries.',
      htmlBody:
        '<h2>SEC-POL-01: Access Control and Privilege Review Policy</h2>' +
        '<p><strong>Mapped Control:</strong> CMMC 2.0 AC.L2-3.1.1 (Authorized Access Control)</p>' +
        '<p>Production changes affecting authentication, role-based access control (RBAC), or token scopes require a recorded Security Lead sign-off before release.</p>' +
        '<ul><li>Verify least-privilege role boundaries before merge.</li><li>Record approver identity and timestamp on the linked Jira work item.</li></ul>'
    },
    workItem: {
      summary: 'Restrict service account API token scopes',
      description:
        'Scopes automated service tokens to read-only project endpoints under SEC-POL-01 (CMMC AC.L2-3.1.1).',
      labels: ['auditpulse-demo', 'cmmc-ac-3-1-1', 'token-scope']
    },
    initialStatus: 'verified',
    initialDriftReason: null,
    requiredGate: 'Security Lead Sign-Off'
  },
  {
    chainId: 'chain-ac-3-1-1-mfa',
    control: {
      id: 'AC.L2-3.1.1',
      framework: 'CMMC 2.0 L2',
      family: 'Access Control',
      title: 'Authorized Access Control',
      requirement:
        'Limit system access to authorized users, processes acting on behalf of authorized users, and devices.'
    },
    policy: {
      code: 'SEC-POL-04',
      title: 'SEC-POL-04: Privileged Access and MFA Standard',
      summary: 'Requires phishing-resistant MFA for all production deployment and administrative accounts.',
      htmlBody:
        '<h2>SEC-POL-04: Privileged Access and MFA Standard</h2>' +
        '<p><strong>Mapped Control:</strong> CMMC 2.0 AC.L2-3.1.1 (Authorized Access Control)</p>' +
        '<p>All privileged administrative access and CI/CD deployment accounts must enforce hardware-backed MFA verified prior to production activation.</p>'
    },
    workItem: {
      summary: 'Enforce hardware MFA on production deploy roles',
      description:
        'Requires FIDO2/WebAuthn MFA verification on production release credentials under SEC-POL-04 (CMMC AC.L2-3.1.1).',
      labels: ['auditpulse-demo', 'cmmc-ac-3-1-1', 'mfa-policy']
    },
    initialStatus: 'verified',
    initialDriftReason: null,
    requiredGate: 'Identity Security Sign-Off'
  },
  {
    chainId: 'chain-cm-3-4-2',
    control: {
      id: 'CM.L2-3.4.2',
      framework: 'CMMC 2.0 L2',
      family: 'Configuration Management',
      title: 'Security Configuration Enforcement',
      requirement:
        'Establish and enforce security configuration settings for information technology products employed in organizational systems.'
    },
    policy: {
      code: 'SEC-POL-02',
      title: 'SEC-POL-02: Production Configuration Baseline Policy',
      summary: 'Defines approved TLS, cipher, and gateway hardening baselines for production releases.',
      htmlBody:
        '<h2>SEC-POL-02: Production Configuration Baseline Policy</h2>' +
        '<p><strong>Mapped Control:</strong> CMMC 2.0 CM.L2-3.4.2 (Security Configuration Enforcement)</p>' +
        '<p>Changes to TLS versions, cipher suites, or ingress security headers must match the approved configuration baseline and carry Platform Security approval.</p>'
    },
    workItem: {
      summary: 'Enforce TLS 1.3 cipher baseline on API gateway',
      description:
        'Applies approved TLS 1.3 configuration baseline on production ingress gateways under SEC-POL-02 (CMMC CM.L2-3.4.2).',
      labels: ['auditpulse-demo', 'cmmc-cm-3-4-2', 'config-baseline']
    },
    initialStatus: 'verified',
    initialDriftReason: null,
    requiredGate: 'Platform Security Approval'
  },
  {
    chainId: 'chain-au-3-3-1',
    control: {
      id: 'AU.L2-3.3.1',
      framework: 'CMMC 2.0 L2',
      family: 'Audit and Accountability',
      title: 'System Auditing',
      requirement:
        'Create and retain system audit logs and records to enable monitoring, analysis, investigation, and reporting.'
    },
    policy: {
      code: 'SEC-POL-03',
      title: 'SEC-POL-03: Audit Logging and Retention Standard',
      summary: 'Requires immutable structured logging for all privilege, policy, and configuration changes.',
      htmlBody:
        '<h2>SEC-POL-03: Audit Logging and Retention Standard</h2>' +
        '<p><strong>Mapped Control:</strong> CMMC 2.0 AU.L2-3.3.1 (System Auditing)</p>' +
        '<p>Services handling privileged actions must emit structured audit events containing actor ID, action type, target resource, and UTC timestamp with 365-day retention.</p>'
    },
    workItem: {
      summary: 'Emit structured audit events for role assignments',
      description:
        'Adds structured audit log emission for workspace role changes under SEC-POL-03 (CMMC AU.L2-3.3.1).',
      labels: ['auditpulse-demo', 'cmmc-au-3-3-1', 'audit-logging']
    },
    initialStatus: 'verified',
    initialDriftReason: null,
    requiredGate: 'Compliance Engineering Review'
  }
];
