import { Text, makeStyles, tokens } from '@fluentui/react-components';
import { changesIn, sameAssignable, type Assignable, type Place, type Role, type RoleDefinition } from './roles';
import { useTexts } from './texts';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  label: { color: tokens.colorNeutralForeground2 },
  part: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS },
  operations: { fontFamily: tokens.fontFamilyMonospace },
});

type ProposedRoleProps = {
  proposed: RoleDefinition;
  /** The role as it is, when there is one. */
  current: Role | undefined;
  /** Where the roles that are not of the platform are held. */
  place: Place;
  nameOfApplication: (code: string) => string;
  titleOf: (role: string) => string;
};

/** What a role would be, for whoever agrees to it: what it adds and what it takes away, when it exists already. */
export function ProposedRole({ proposed, current, place, nameOfApplication, titleOf }: ProposedRoleProps) {
  const styles = useStyles();
  const texts = useTexts();
  const assigns = ({ compartment, platform, roles }: Assignable) =>
    [
      ...(platform ? [texts.assignsEvery('platform')] : []),
      ...(compartment === 'all' ? [texts.assignsEvery(place)] : compartment === 'business' ? [texts.assignsBusiness(place)] : []),
      ...roles.map(titleOf),
    ].join(', ') || texts.assignsNone;
  const kindOf = ({ scope, category }: RoleDefinition) => texts.roleKind(category, scope === 'platform' ? 'platform' : place);
  const changes = changesIn(proposed.operations, current?.operations ?? [], nameOfApplication);
  const line = (label: string | null, operations: string[]) =>
    operations.length > 0 && (
      <Text>
        {label && `${label}${texts.colon}`}
        <span className={styles.operations}>{operations.join(', ')}</span>
      </Text>
    );
  return (
    <div className={styles.root}>
      <div className={styles.part}>
        <Text>{kindOf(proposed)}</Text>
        {current && kindOf(current) !== kindOf(proposed) && <Text className={styles.label}>{texts.before(kindOf(current))}</Text>}
        {current && current.displayName !== proposed.displayName && <Text>{texts.newName(proposed.displayName)}</Text>}
      </div>
      <div className={styles.part}>
        <Text className={styles.label}>{texts.roleHolds}</Text>
        {changes.length === 0 && <Text>{texts.roleHoldsNothing}</Text>}
      </div>
      {changes.map(({ application, added, removed, kept }) => (
        <div key={application} className={styles.part}>
          <Text weight="semibold">{nameOfApplication(application)}</Text>
          {line(current ? texts.permissionsAdded : null, added)}
          {line(texts.permissionsRemoved, removed)}
          {line(texts.permissionsKept, kept)}
        </div>
      ))}
      <div className={styles.part}>
        <Text className={styles.label}>{texts.roleAssigns}</Text>
        <Text>{assigns(proposed.assignable)}</Text>
        {current && !sameAssignable(current.assignable, proposed.assignable) && <Text className={styles.label}>{texts.before(assigns(current.assignable))}</Text>}
      </div>
    </div>
  );
}
