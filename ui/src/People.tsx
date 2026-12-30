import { Title2 } from '@fluentui/react-components';
import { useTexts } from './texts';

export function People() {
  const texts = useTexts();
  return <Title2 as="h1">{texts.people}</Title2>;
}
