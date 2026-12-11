import { useParams } from 'react-router';
import { Placeholder } from '../shared/ui';
import { t } from '../../i18n';
import { useLang } from '../../i18n/react';

export default function DesignForm() {
  const { id } = useParams();
  return <Placeholder title={t(useLang(), id ? 'app.edit.title' : 'app.new.title')} />;
}
