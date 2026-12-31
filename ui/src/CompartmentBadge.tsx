import { Badge, type BadgeProps } from '@fluentui/react-components';
import type { CompartmentState } from './registry';
import { useTexts } from './texts';

const colors: Record<CompartmentState, BadgeProps['color']> = { active: 'success', suspended: 'warning', terminated: 'informative' };

export function CompartmentBadge({ state }: { state: CompartmentState }) {
  const texts = useTexts();
  return <Badge appearance="tint" color={colors[state]}>{texts.compartmentStates[state]}</Badge>;
}
