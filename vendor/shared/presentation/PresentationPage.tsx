import { theme } from 'antd';
import { useViewActive } from '../RetainedView';
import { browserOfficeFrame } from '../file-preview/office/browserScript';
import { savePresentationCopy } from './browserFiles';
import { PresentationWorkspace } from './PresentationWorkspace';
import './presentation.less';

export function PresentationPage({ mobile = false, onBack }: { mobile?: boolean; onBack(): void }) {
  const active = useViewActive();
  const { token } = theme.useToken();
  return <PresentationWorkspace active={active} mobile={mobile} fontSize={token.fontSize}
    loadFrame={browserOfficeFrame} saveCopy={savePresentationCopy} onBack={onBack} />;
}
