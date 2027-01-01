import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  SQUAD_NAME_MAX,
  SQUAD_NAME_MIN,
  SQUAD_SCHOOL_MAX,
  SQUAD_SCHOOL_MIN,
  createSquadRequest,
  formatSquadCode,
  parseSquadCode,
  squadInitials,
  squadInviteText,
  whatsAppShareUrl,
  type MySquad,
  type SquadMember,
} from '@fizzix/shared';
import brand from '@/brand/brand.json';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { ErrorMessage } from '@/components/error-message';
import { LimitState } from '@/components/limit-state';
import { PrimaryButton } from '@/components/primary-button';
import { Screen } from '@/components/screen';
import { SkeletonBlock } from '@/components/skeleton';
import { TextButton } from '@/components/text-button';
import { TextField } from '@/components/text-field';
import { analytics } from '@/lib/analytics';
import type { LoadError } from '@/lib/errors';
import { radius, space, useTheme } from '@/theme';
import {
  createSquad,
  loadMySquad,
  leaveSquad,
  makeSquadCaptain,
  removeSquadMember,
  type SquadCall,
  type SquadError,
} from './squad';

type State =
  | { status: 'loading' }
  | { status: 'error'; error: LoadError | 'session_expired' }
  | { status: 'none'; canCreate: boolean }
  | { status: 'ready'; squad: MySquad };

type Pending = { kind: 'remove' | 'captain'; member: SquadMember } | { kind: 'leave' } | null;

/**
 * ST-64 · My squad (Screen 17). No squad yet: a Premium student names one (and may add a
 * school tag) and becomes its captain; the free plan is pointed to Premium. With a squad: the
 * squad card, the invite code and a WhatsApp invite with the link, and the members. The
 * captain can remove a member or make someone else captain.
 */
export function SquadScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const [state, setState] = useState<State>({ status: 'loading' });

  const show = useCallback((res: SquadCall) => {
    if (!res.ok) return false;
    const { squad, can_create } = res.value;
    setState(squad ? { status: 'ready', squad } : { status: 'none', canCreate: can_create });
    return true;
  }, []);

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    const res = await loadMySquad();
    if (!res.ok) {
      setState({
        status: 'error',
        error: res.error === 'network' || res.error === 'session_expired' ? res.error : 'internal',
      });
      return;
    }
    show(res);
    analytics.track('squad_viewed', {
      has_squad: res.value.squad !== null,
      captain: res.value.squad?.my_role === 'captain',
    });
  }, [show]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Screen testID="squad-screen">
      <View style={styles.header}>
        <TextButton testID="squad-back" label={t('squad.back')} onPress={() => router.back()} />
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          {t('squad.title')}
        </Text>
      </View>

      {state.status === 'loading' ? (
        <View
          testID="squad-loading"
          accessible
          accessibilityLabel={t('common.loading')}
          style={styles.gap}
        >
          <SkeletonBlock height={140} />
          <SkeletonBlock height={100} />
          <SkeletonBlock height={160} />
        </View>
      ) : state.status === 'error' ? (
        <ErrorMessage
          testID="squad-error"
          message={t(`squad.errors.${state.error}`)}
          actionLabel={t('states.retry')}
          onAction={() => void load()}
        />
      ) : state.status === 'none' ? (
        <View style={styles.gap}>
          {state.canCreate ? <CreateSquad onCreated={show} /> : <NoPremium />}
          <JoinByCode />
        </View>
      ) : (
        <SquadView squad={state.squad} onChanged={show} />
      )}
    </Screen>
  );
}

function NoPremium() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <View style={styles.gap}>
      <Text style={[styles.body, { color: colors.textMuted }]}>{t('squad.intro')}</Text>
      <LimitState
        testID="squad-premium"
        kind="premium_required"
        onUpgrade={() => {
          analytics.track('squad_premium_opened');
          router.push('/premium');
        }}
      />
      <Text style={[styles.body, { color: colors.textMuted }]}>{t('squad.premiumNote')}</Text>
    </View>
  );
}

/** ST-65 · a friend read out or typed their code: open its invite. */
function JoinByCode() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const [code, setCode] = useState('');
  const [bad, setBad] = useState(false);
  const open = () => {
    const parsed = parseSquadCode(code);
    setBad(!parsed);
    if (!parsed) return;
    analytics.track('squad_code_entered');
    router.push(`/s/${parsed}`);
  };
  return (
    <View
      testID="squad-join-code"
      style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}
    >
      <Text style={[styles.panelTitle, { color: colors.text }]}>{t('squad.joinTitle')}</Text>
      <TextField
        testID="squad-code-input"
        label={t('squad.codeLabel')}
        value={code}
        onChangeText={(v) => {
          setCode(v);
          if (bad) setBad(false);
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={10}
        status={
          bad
            ? { kind: 'error', text: t('squad.errors.bad_code') }
            : { kind: 'hint', text: t('squad.codeHint') }
        }
      />
      <PrimaryButton testID="squad-code-open" label={t('squad.codeOpen')} onPress={open} />
    </View>
  );
}

function CreateSquad(props: { onCreated(res: SquadCall): boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [name, setName] = useState('');
  const [school, setSchool] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SquadError | null>(null);
  const [tried, setTried] = useState(false);

  const request = createSquadRequest.safeParse({ p_name: name, p_school: school });
  const nameBad = tried && !createSquadRequest.shape.p_name.safeParse(name).success;
  const schoolBad = tried && !createSquadRequest.shape.p_school.safeParse(school).success;

  const create = async () => {
    setTried(true);
    setError(null);
    if (!request.success) return;
    setBusy(true);
    const res = await createSquad(request.data.p_name, request.data.p_school);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      analytics.track('squad_create_failed', { reason: res.error });
      return;
    }
    analytics.track('squad_created', { school: request.data.p_school !== null });
    props.onCreated(res);
  };

  // The server checks the name and school together for rude words; the message sits under
  // the name.
  const nameError =
    nameBad || error === 'invalid_name'
      ? t('squad.errors.invalid_name')
      : error === 'name_not_allowed'
        ? t('squad.errors.name_not_allowed')
        : null;
  const schoolError =
    schoolBad || error === 'invalid_school' ? t('squad.errors.invalid_school') : null;
  const otherError =
    error && error !== 'name_not_allowed' && error !== 'invalid_name' && error !== 'invalid_school'
      ? error
      : null;

  return (
    <View style={styles.gap}>
      <Text style={[styles.body, { color: colors.textMuted }]}>{t('squad.intro')}</Text>
      <TextField
        testID="squad-name"
        label={t('squad.nameLabel')}
        value={name}
        onChangeText={(v) => {
          setName(v);
          if (error) setError(null);
        }}
        maxLength={SQUAD_NAME_MAX + 10}
        autoCapitalize="words"
        status={
          nameError
            ? { kind: 'error', text: nameError }
            : {
                kind: 'hint',
                text: t('squad.nameHint', { min: SQUAD_NAME_MIN, max: SQUAD_NAME_MAX }),
              }
        }
      />
      <TextField
        testID="squad-school"
        label={t('squad.schoolLabel')}
        value={school}
        onChangeText={(v) => {
          setSchool(v);
          if (error) setError(null);
        }}
        maxLength={SQUAD_SCHOOL_MAX + 10}
        autoCapitalize="words"
        status={
          schoolError
            ? { kind: 'error', text: schoolError }
            : {
                kind: 'hint',
                text: t('squad.schoolHint', { min: SQUAD_SCHOOL_MIN, max: SQUAD_SCHOOL_MAX }),
              }
        }
      />
      {otherError === 'premium_required' ? (
        <NoPremium />
      ) : otherError ? (
        <ErrorMessage testID="squad-create-error" message={t(`squad.errors.${otherError}`)} />
      ) : null}
      <PrimaryButton
        testID="squad-create"
        label={t('squad.create')}
        loading={busy}
        onPress={() => void create()}
      />
      <Text style={[styles.note, { color: colors.textMuted }]}>{t('squad.captainNote')}</Text>
    </View>
  );
}

function SquadView(props: { squad: MySquad; onChanged(res: SquadCall): boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const s = props.squad;
  const captain = s.members.find((m) => m.role === 'captain');
  const iAmCaptain = s.my_role === 'captain';
  const [pending, setPending] = useState<Pending>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SquadError | 'no_whatsapp' | null>(null);

  const invite = async () => {
    setError(null);
    const message = squadInviteText(s, {
      invite: (name, code) => t('squad.inviteMessage', { app: brand.appName, name, code }),
    });
    try {
      await Linking.openURL(whatsAppShareUrl(message));
      analytics.track('squad_invite_sent', { via: 'whatsapp' });
    } catch {
      // No WhatsApp: the phone's share sheet instead.
      try {
        const sent = await Share.share({ message });
        if (sent.action === Share.sharedAction)
          analytics.track('squad_invite_sent', { via: 'share' });
      } catch {
        setError('no_whatsapp');
      }
    }
  };

  const confirm = async () => {
    if (!pending) return;
    const p = pending;
    const kind = p.kind;
    setPending(null);
    setBusy(true);
    setError(null);
    const res =
      p.kind === 'leave'
        ? await leaveSquad()
        : p.kind === 'remove'
          ? await removeSquadMember(p.member.member_id)
          : await makeSquadCaptain(p.member.member_id);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      analytics.track('squad_change_failed', { kind, reason: res.error });
      return;
    }
    analytics.track(
      kind === 'leave'
        ? 'squad_left'
        : kind === 'remove'
          ? 'squad_member_removed'
          : 'squad_captain_changed',
      kind === 'leave' ? { captain: iAmCaptain, members: s.member_count } : undefined,
    );
    props.onChanged(res);
  };

  return (
    <View style={styles.gap}>
      <View testID="squad-card" style={[styles.card, { backgroundColor: colors.primary }]}>
        <View style={styles.cardHead}>
          <View style={[styles.badge, { backgroundColor: colors.surface }]}>
            <Text style={[styles.badgeText, { color: colors.primary }]}>
              {squadInitials(s.name)}
            </Text>
          </View>
          <View style={styles.cardText}>
            <Text testID="squad-name-title" style={[styles.squadName, { color: colors.onPrimary }]}>
              {s.name}
            </Text>
            <Text testID="squad-meta" style={[styles.squadMeta, { color: colors.onPrimary }]}>
              {[
                s.school,
                t('squad.members', { count: s.member_count }),
                captain?.username ? t('squad.captainIs', { name: captain.username }) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
        </View>
      </View>

      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
        ]}
      >
        <View style={styles.inviteHead}>
          <Text style={[styles.panelTitle, { color: colors.text }]}>{t('squad.inviteTitle')}</Text>
          <Text
            testID="squad-code"
            accessibilityLabel={t('squad.codeA11y', {
              code: formatSquadCode(s.code).split('').join(' '),
            })}
            style={[styles.code, { backgroundColor: colors.background, color: colors.text }]}
          >
            {formatSquadCode(s.code)}
          </Text>
        </View>
        <PrimaryButton
          testID="squad-invite"
          label={t('squad.invite')}
          onPress={() => void invite()}
        />
        <Text style={[styles.note, { color: colors.textMuted }]}>{t('squad.inviteNote')}</Text>
      </View>

      <View
        testID="squad-members"
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
        ]}
      >
        <Text style={[styles.panelTitle, { color: colors.text }]}>
          {t('squad.membersTitle', { count: s.member_count })}
        </Text>
        {s.members.map((m, i) => (
          <MemberRow
            key={m.member_id}
            index={i}
            member={m}
            canManage={iAmCaptain && !m.is_me && !busy}
            onRemove={() => setPending({ kind: 'remove', member: m })}
            onCaptain={() => setPending({ kind: 'captain', member: m })}
          />
        ))}
        {iAmCaptain && s.member_count === 1 ? (
          <Text testID="squad-alone" style={[styles.note, { color: colors.textMuted }]}>
            {t('squad.alone')}
          </Text>
        ) : null}
      </View>

      {error ? (
        <ErrorMessage testID="squad-change-error" message={t(`squad.errors.${error}`)} />
      ) : null}

      {/* ST-66: Screen 18, squad vs squad battles. */}
      <PrimaryButton
        testID="squad-battles"
        label={iAmCaptain ? t('squad.battleCaptain') : t('squad.battles')}
        onPress={() => router.push('/battles')}
      />

      {/* ST-67: the weekly league and cheers. */}
      <PrimaryButton
        testID="squad-league"
        label={t('squad.league')}
        onPress={() => router.push('/league')}
      />

      {/* ST-65: anyone can leave at any time. */}
      <TextButton
        testID="squad-leave"
        label={t('squad.leave')}
        onPress={() => setPending({ kind: 'leave' })}
      />

      <ConfirmDialog
        testID="squad-confirm"
        visible={pending !== null}
        title={
          pending?.kind === 'leave'
            ? t('squad.leaveTitle', { name: s.name })
            : pending?.kind === 'remove'
              ? t('squad.removeTitle', { name: pending.member.username ?? t('squad.someone') })
              : t('squad.captainTitle', {
                  name: pending?.member.username ?? t('squad.someone'),
                })
        }
        body={
          pending?.kind === 'leave'
            ? iAmCaptain && s.member_count > 1
              ? t('squad.leaveBodyCaptain')
              : iAmCaptain
                ? t('squad.leaveBodyLast')
                : t('squad.leaveBody')
            : pending?.kind === 'remove'
              ? t('squad.removeBody')
              : t('squad.captainBody')
        }
        confirmLabel={
          pending?.kind === 'leave'
            ? t('squad.leaveConfirm')
            : pending?.kind === 'remove'
              ? t('squad.remove')
              : t('squad.makeCaptain')
        }
        cancelLabel={t('squad.cancel')}
        destructive={pending?.kind === 'remove' || pending?.kind === 'leave'}
        onConfirm={() => void confirm()}
        onCancel={() => setPending(null)}
      />
    </View>
  );
}

function MemberRow(props: {
  index: number;
  member: SquadMember;
  canManage: boolean;
  onRemove(): void;
  onCaptain(): void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const m = props.member;
  const name = m.username ?? t('squad.someone');
  const label = [
    m.is_me ? t('squad.you', { name }) : name,
    m.role === 'captain' ? t('squad.captain') : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <View
      testID={`squad-member-${props.index}`}
      style={[
        styles.member,
        m.is_me && { backgroundColor: colors.background, borderRadius: radius.md },
      ]}
    >
      <View
        style={[styles.avatar, { backgroundColor: m.is_me ? colors.primary : colors.background }]}
      >
        <Text style={[styles.avatarText, { color: m.is_me ? colors.onPrimary : colors.primary }]}>
          {(Array.from(name)[0] ?? '?').toUpperCase()}
        </Text>
      </View>
      <Text
        testID={`squad-member-${props.index}-name`}
        numberOfLines={1}
        style={[styles.memberName, { color: colors.text }, m.is_me && styles.bold]}
      >
        {label}
      </Text>
      {props.canManage ? (
        <View style={styles.memberActions}>
          <Pressable
            testID={`squad-member-${props.index}-captain`}
            accessibilityRole="button"
            accessibilityLabel={t('squad.makeCaptainA11y', { name })}
            onPress={props.onCaptain}
            hitSlop={6}
            style={({ pressed }) => [styles.smallAction, pressed && styles.dim]}
          >
            <Text style={[styles.smallActionText, { color: colors.primary }]}>
              {t('squad.makeCaptainShort')}
            </Text>
          </Pressable>
          <Pressable
            testID={`squad-member-${props.index}-remove`}
            accessibilityRole="button"
            accessibilityLabel={t('squad.removeA11y', { name })}
            onPress={props.onRemove}
            hitSlop={6}
            style={({ pressed }) => [styles.smallAction, pressed && styles.dim]}
          >
            <Text style={[styles.smallActionText, { color: colors.danger }]}>
              {t('squad.remove')}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 14 },
  header: { gap: 6, alignItems: 'flex-start' },
  title: { fontSize: 24, fontWeight: '800' },
  body: { fontSize: 15, lineHeight: 22 },
  note: { fontSize: 13, lineHeight: 19 },
  card: { borderRadius: 24, padding: 18, gap: 12 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 22, fontWeight: '800' },
  cardText: { flex: 1, gap: 2 },
  squadName: { fontSize: 20, fontWeight: '800' },
  squadMeta: { fontSize: 13, opacity: 0.9 },
  panel: { borderWidth: 1, borderRadius: 20, padding: space.lg, gap: 10 },
  panelTitle: { fontSize: 15, fontWeight: '800' },
  inviteHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  code: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    overflow: 'hidden',
  },
  member: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 8,
    marginHorizontal: -8,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 13, fontWeight: '800' },
  memberName: { flex: 1, fontSize: 14 },
  bold: { fontWeight: '700' },
  memberActions: { flexDirection: 'row', gap: 4 },
  smallAction: { minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' },
  smallActionText: { fontSize: 13, fontWeight: '700' },
  dim: { opacity: 0.7 },
});
