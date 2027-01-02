'use client';

import { useContext, useEffect, useRef, useState, type RefObject } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Dropdown, Input, Label, Modal, OverlayTriggerStateContext, Spinner, TextField, toast } from '@heroui/react';
import { Plus, UsersRound, X } from 'lucide-react';
import { apiFetch, getErrorMessage } from '../lib/api-client';
import { UserAvatar } from './UserIdentity';

export interface SwitchableAccount {
  slot: number | 'current';
  id: string;
  username: string;
  displayName: string;
  avatarPath: string | null;
  role: string;
}

type OnRemove = (account: SwitchableAccount) => void;

export function AccountSwitchSubmenu({ onRemove }: { onRemove: OnRemove }) {
  const trigger = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  return (
    <Dropdown.SubmenuTrigger delay={100}>
      <Dropdown.Item ref={trigger} id="switch-account" textValue="切换账号">
        <UsersRound className="size-4 shrink-0 text-muted" />
        <Label>切换账号</Label>
        <Dropdown.SubmenuIndicator />
      </Dropdown.Item>
      <Dropdown.Popover ref={panel} offset={4} className="w-72 max-w-[calc(100vw-1.5rem)]">
        <AccountMenu trigger={trigger} panel={panel} signedIn onRemove={onRemove} />
      </Dropdown.Popover>
    </Dropdown.SubmenuTrigger>
  );
}

export function AccountSwitchButton({ onRemove }: { onRemove: OnRemove }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <Dropdown isOpen={open} onOpenChange={setOpen}>
      <Button ref={trigger} size="sm" variant="ghost" aria-label="切换账号" isIconOnly
        onHoverStart={(event) => { if (event.pointerType === 'mouse') setOpen(true); }}>
        <UsersRound className="size-4" />
      </Button>
      <Dropdown.Popover ref={panel} placement="bottom end" offset={4} className="w-72 max-w-[calc(100vw-1.5rem)]">
        <AccountMenu trigger={trigger} panel={panel} signedIn={false} onRemove={onRemove} />
      </Dropdown.Popover>
    </Dropdown>
  );
}

/** Keep the portaled panel open while the pointer crosses the gap from its trigger. */
function useHoverDismiss(trigger: RefObject<HTMLElement | null>, panel: RefObject<HTMLElement | null>, close?: () => void) {
  useEffect(() => {
    if (!close) return;
    let trackingMouse = trigger.current?.matches(':hover') ?? false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const track = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      const target = event.type === 'pointerout' ? event.relatedTarget : event.target;
      if (target instanceof Node && (trigger.current?.contains(target) || panel.current?.contains(target))) {
        trackingMouse = true;
        clearTimeout(timer);
        timer = undefined;
      } else if (trackingMouse && timer === undefined) {
        timer = setTimeout(close, 230);
      }
    };
    document.addEventListener('pointermove', track, true);
    document.addEventListener('pointerover', track, true);
    document.addEventListener('pointerout', track, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('pointermove', track, true);
      document.removeEventListener('pointerover', track, true);
      document.removeEventListener('pointerout', track, true);
    };
  }, [trigger, panel, close]);
}

function AccountMenu({ trigger, panel, signedIn, onRemove }: {
  trigger: RefObject<HTMLElement | null>;
  panel: RefObject<HTMLElement | null>;
  signedIn: boolean;
  onRemove: OnRemove;
}) {
  const router = useRouter();
  const overlay = useContext(OverlayTriggerStateContext);
  const open = Boolean(overlay?.isOpen);
  useHoverDismiss(trigger, panel, open ? overlay?.close : undefined);
  const [result, setResult] = useState<SwitchableAccount[] | 'error' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void apiFetch<{ accounts: SwitchableAccount[] }>('/api/auth/accounts').then(
      ({ accounts }) => { if (active) setResult(accounts); },
      () => { if (active) setResult('error'); },
    );
    return () => { active = false; };
  }, [open, attempt]);

  const add = async () => {
    setBusy(true);
    try {
      if (signedIn) await apiFetch('/api/auth/accounts/save', { method: 'POST' });
      overlay?.close();
      router.push('/login?add=1');
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const activate = async (account: SwitchableAccount) => {
    setBusy(true);
    try {
      await apiFetch('/api/auth/accounts/switch', { method: 'POST', body: { slot: account.slot, userId: account.id } });
      window.location.assign('/');
    } catch (err) {
      toast.danger(getErrorMessage(err));
      setResult(null);
      setAttempt((n) => n + 1);
      setBusy(false);
    }
  };

  return (
    <Dropdown.Menu aria-label="切换账号" className="grid grid-cols-[minmax(0,1fr)_auto] gap-1">
      {result === null ? (
        <Dropdown.Item id="loading-accounts" textValue="加载账号" isDisabled className="col-span-2">
          <Spinner size="sm" /> <Label>加载账号…</Label>
        </Dropdown.Item>
      ) : result === 'error' ? (
        <Dropdown.Item id="retry-accounts" className="col-span-2" shouldCloseOnSelect={false}
          onAction={() => { setResult(null); setAttempt((n) => n + 1); }}>
          <Label>无法读取账号，重试</Label>
        </Dropdown.Item>
      ) : result.length === 0 ? (
        <Dropdown.Item id="no-accounts" isDisabled className="col-span-2">
          <Label>暂无已保存的账号</Label>
        </Dropdown.Item>
      ) : result.flatMap((account) => [
        <Dropdown.Item key={account.id} id={`switch-${account.id}`} textValue={account.displayName}
          isDisabled={busy || account.slot === 'current'} shouldCloseOnSelect={false}
          className="min-w-0" onAction={() => void activate(account)}>
          <UserAvatar name={account.displayName} avatarPath={account.avatarPath} role={account.role} size="sm" />
          <Label className="truncate">{account.displayName}</Label>
          {account.slot === 'current' ? <span className="shrink-0 text-xs text-muted">当前</span> : null}
        </Dropdown.Item>,
        <Dropdown.Item key={`remove-${account.id}`} id={`remove-${account.id}`} textValue={`移除账号 ${account.username}`}
          aria-label={`移除账号 ${account.username}`} isDisabled={busy} variant="danger"
          className="justify-center px-2" onAction={() => onRemove(account)}>
          <X className="size-4" />
        </Dropdown.Item>,
      ])}
      <Dropdown.Item id="add-account" textValue="添加其他账号" isDisabled={busy} shouldCloseOnSelect={false}
        className="col-span-2" onAction={() => void add()}>
        <Plus className="size-4" /> <Label>添加其他账号</Label>
      </Dropdown.Item>
    </Dropdown.Menu>
  );
}

export function AccountRemovalDialog({ account, onClose }: { account: SwitchableAccount; onClose: () => void }) {
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    if (confirmation !== '我已确定') return;
    setBusy(true);
    try {
      const { active } = await apiFetch<{ active: boolean }>('/api/auth/accounts/remove', {
        method: 'POST', body: { slot: account.slot, userId: account.id, confirmation },
      });
      if (account.slot === 'current') {
        window.location.assign(active ? '/' : '/login');
        return;
      }
      onClose();
      toast.success('已移除账号');
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal.Backdrop isOpen onOpenChange={(next) => { if (!next && !busy) onClose(); }}>
      <Modal.Container size="sm">
        <Modal.Dialog>
          <Modal.Header><Modal.Heading>移除此浏览器上的账号？</Modal.Heading></Modal.Header>
          <Modal.Body>
            <p className="text-sm text-muted">将退出「{account.displayName}」在此处保存的会话，不会删除社区账号。</p>
            <TextField value={confirmation} onChange={setConfirmation}>
              <Label>输入「我已确定」以确认</Label>
              <Input autoComplete="off" />
            </TextField>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" isDisabled={busy} onPress={onClose}>取消</Button>
            <Button variant="danger" isDisabled={busy || confirmation !== '我已确定'} onPress={() => void remove()}>移除账号</Button>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
