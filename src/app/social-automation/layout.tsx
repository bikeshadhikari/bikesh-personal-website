import type { Metadata } from 'next';
import '@/styles/automation.css';

/** The Social Media Automation dashboard: its own address, sign-in and look. */
export const metadata: Metadata = {
  title: { default: 'Social Media Automation', template: '%s · Social Media Automation' },
  robots: { index: false, follow: false },
};

export default function AutomationLayout({ children }: { children: React.ReactNode }) {
  return <div className="ad">{children}</div>;
}
