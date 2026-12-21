'use client';

import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Input, Label, Spinner, Switch, TextArea, TextField, toast } from '@heroui/react';
import { apiFetch, getErrorMessage } from '../../lib/api-client';
import { FEATURE_SETTING_LABELS } from '../../lib/constants';

interface RuntimeSettingRow {
  key: string;
  value: unknown;
}

export function SettingsPanel() {
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  const [announcement, setAnnouncement] = useState('');
  const [bannedWordsText, setBannedWordsText] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const bannedWordCount = useMemo(
    () => bannedWordsText.split(/\r?\n/).filter((w) => w.trim().length > 0).length,
    [bannedWordsText],
  );

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch<{
        settings: RuntimeSettingRow[] | Record<string, unknown>;
      }>('/api/admin/settings');
      const next: Record<string, unknown> = {};
      for (const item of FEATURE_SETTING_LABELS) {
        next[item.key] = item.defaultValue;
      }
      if (Array.isArray(res.settings)) {
        for (const row of res.settings) {
          if (row && typeof row.key === 'string') {
            next[row.key] = row.value;
          }
        }
      } else if (res.settings && typeof res.settings === 'object') {
        Object.assign(next, res.settings);
      }
      setSettings(next);
      setAnnouncement(typeof next.announcement === 'string' ? next.announcement : '');
      const words = Array.isArray(next.bannedWords)
        ? next.bannedWords.filter((w): w is string => typeof w === 'string')
        : [];
      setBannedWordsText(words.join('\n'));
    } catch (err) {
      const msg = getErrorMessage(err);
      setLoadError(msg);
      toast.danger(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const saveSetting = async (key: string, value: unknown) => {
    setSavingKey(key);
    try {
      await apiFetch('/api/admin/settings', { method: 'PATCH', body: { key, value } });
      setSettings((prev) => ({ ...prev, [key]: value }));
      toast.success('设置已保存');
    } catch (err) {
      toast.danger(getErrorMessage(err));
    } finally {
      setSavingKey(null);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Spinner size="sm" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex flex-col items-start gap-3 py-4">
        <Alert status="danger" className="rounded-xl shadow-none">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>加载站点设置失败</Alert.Title>
            <Alert.Description>{loadError}</Alert.Description>
          </Alert.Content>
        </Alert>
        <Button variant="secondary" onPress={() => void load()}>
          重试
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="divide-y divide-separator border-b border-separator">
        {FEATURE_SETTING_LABELS.filter((item) => item.type === 'boolean').map((item) => (
          <div key={item.key} className="flex items-center justify-between gap-4 py-3.5">
            <div>
              <p className="text-sm font-medium">{item.label}</p>
              <p className="text-xs text-muted">{item.description}</p>
            </div>
            <Switch
              isSelected={Boolean(settings[item.key])}
              isDisabled={savingKey === item.key}
              onChange={(val) => void saveSetting(item.key, val)}
              aria-label={item.label}
            >
              <Switch.Content>
                <Switch.Control><Switch.Thumb /></Switch.Control>
              </Switch.Content>
            </Switch>
          </div>
        ))}
      </div>

      <section className="flex flex-col gap-3 border-b border-separator pb-6">
        <TextField fullWidth>
          <Label>站点公告横幅</Label>
          <Input
            variant="secondary"
            value={announcement}
            onChange={(e) => setAnnouncement(e.target.value)}
            placeholder="留空则隐藏首页顶部公告条"
          />
        </TextField>
        <div>
          <Button
            variant="primary"
            isDisabled={savingKey === 'announcement'}
            onPress={() => void saveSetting('announcement', announcement.trim())}
          >
            保存公告
          </Button>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <TextField fullWidth>
          <Label>违禁词列表（共 {bannedWordCount} 条，每行一个）</Label>
          <TextArea
            variant="secondary"
            rows={10}
            value={bannedWordsText}
            onChange={(e) => setBannedWordsText(e.target.value)}
            placeholder="每行输入一个违禁词…"
          />
        </TextField>
        <div>
          <Button
            variant="primary"
            isDisabled={savingKey === 'bannedWords'}
            onPress={() => {
              const list = bannedWordsText
                .split(/\r?\n/)
                .map((w) => w.trim())
                .filter(Boolean);
              void saveSetting('bannedWords', list);
            }}
          >
            保存违禁词
          </Button>
        </div>
      </section>
    </div>
  );
}
