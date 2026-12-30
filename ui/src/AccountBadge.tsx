import { Badge, type BadgeProps } from '@fluentui/react-components';
import { useState } from 'react';
import { stateOf, type Account, type AccountState } from './accounts';
import { useTexts } from './texts';

const colors: Record<AccountState, BadgeProps['color']> = { blocked: 'danger', locked: 'warning', awaitingActivation: 'informative', active: 'success' };

export function AccountBadge({ account }: { account: Account }) {
  const texts = useTexts();
  const [now] = useState(() => new Date());
  const state = stateOf(account, now);
  return <Badge appearance="tint" color={colors[state]}>{texts.accountStates[state]}</Badge>;
}
