import { Placeholder } from '../shared/ui';
import { t } from '../../i18n';
import { useLang } from '../../i18n/react';

export default function Explore() {
  return <Placeholder title={t(useLang(), 'public.explore.title')} />;
}
