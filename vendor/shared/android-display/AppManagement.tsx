import { useEffect, useRef, useState } from 'react';
import { Button, Modal, Progress, Tooltip, message, theme } from 'antd';
import { FileUp, PackageOpen } from 'lucide-react';
import { getLocale } from '../localization/browserClient';
import { apkIssue, installApk, type ImportRequest, type PackageTarget } from './apkTransfer';
import { label, problem } from './model';
import type { AndroidApp } from './protocol';
import type { Workspace } from './useWorkspace';
import styles from './AppManagement.module.less';

type PackageTask = ImportRequest | (PackageTarget & { app: AndroidApp });
interface Props {
  task: PackageTask;
  ws: Workspace;
  close: () => void;
  success: () => void;
}

function targetFor(ws: Workspace): PackageTarget | undefined {
  const { client, device, busy, catalog } = ws;
  if (!client || busy || catalog.loading || catalog.error || device?.status !== 'online') return;
  if (typeof catalog.user !== 'number') return;
  return { device, client, user: catalog.user };
}

function sameTarget(ws: Workspace, task: PackageTarget) {
  return ws.client === task.client && ws.device?.status === 'online'
    && ws.device.serial === task.device.serial && ws.catalog.user === task.user;
}

function description(task: PackageTask) {
  if ('app' in task) return task.app.package;
  const kb = task.file.size / 1024;
  const format = new Intl.NumberFormat(getLocale(), {
    style: 'unit', unit: kb >= 1024 ? 'megabyte' : 'kilobyte', maximumFractionDigits: 2,
  });
  return format.format(kb >= 1024 ? kb / 1024 : kb);
}

function usePackageTask({ task, ws, close, success }: Props) {
  const operation = useRef<AbortController>();
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState<ReturnType<typeof problem>>();
  const current = sameTarget(ws, task);
  const working = progress !== undefined;
  const committed = progress === 100;
  useEffect(() => () => operation.current?.abort(), []);
  useEffect(() => {
    if (!current && !committed) operation.current?.abort();
  }, [current, committed]);
  const cancel = () => {
    if (committed) return;
    operation.current?.abort();
    close();
  };
  const submit = async () => {
    if (!current || !targetFor(ws) || operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setError(undefined);
    try {
      if ('app' in task) {
        setProgress(100);
        const id = task.app.package;
        await task.client.call({ action: 'uninstall', serial: task.device.serial, user: task.user, package: id });
        ws.prefs.remove(id);
        ws.catalog.remove(id);
      } else {
        setProgress(0);
        await installApk({ ...task, signal: controller.signal, progress: setProgress });
      }
      ws.refresh();
      success();
    } catch (reason) {
      if (!controller.signal.aborted) {
        const issue = problem(reason, 'packageUnknown');
        setError(issue);
        if (issue === 'packageUnknown' || issue === 'unavailable') ws.refresh();
      }
      setProgress(undefined);
      operation.current = undefined;
    }
  };
  return { progress, working, committed, cancel, submit, error: current ? error : 'unavailable' as const };
}

function PackageDialog(props: Props) {
  const { task, ws } = props;
  const { token } = theme.useToken();
  const removing = 'app' in task;
  const { device } = task;
  const state = usePackageTask(props);
  const phase = state.committed ? 'installing' : 'transferringApk';
  const confirm = label(removing ? 'uninstall' : 'install');
  return <Modal open centered width={400} title={label(removing ? 'uninstallApp' : 'installApp')}
    maskClosable={!state.working} keyboard={!state.committed} closable={!state.committed}
    onCancel={state.cancel} onOk={state.submit} confirmLoading={state.committed}
    cancelText={label('cancel')} cancelButtonProps={{ disabled: state.committed, autoFocus: true }}
    okText={confirm} okButtonProps={{ danger: removing, 'aria-label': confirm,
      disabled: !targetFor(ws) || !sameTarget(ws, task) || state.working }}>
    <div className={styles.packageTask}>
      <div className={styles.packageFile}>
        {removing && task.app.icon
          ? <img src={'data:image/png;base64,' + task.app.icon} alt="" />
          : <PackageOpen size="2em" color={token.colorPrimary} aria-hidden />}
        <div><strong>{removing ? task.app.name : task.file.name}</strong>
          <div style={{ color: token.colorTextSecondary }}>{description(task)}</div></div>
      </div>
      <div><span style={{ color: token.colorTextSecondary }}>{label('device')}</span>
        <div>{device.name}{device.name !== device.serial && ' · ' + device.serial}</div>
      </div>
      {state.working ? <div role="status">
        {label(removing ? 'uninstalling' : phase)}
        {!state.committed && <Progress percent={state.progress} size="small" />}
      </div> : <div className={styles.hint}>{label(removing ? 'uninstallHint' : 'installHint')}</div>}
      {state.error && <div role="alert" style={{ color: token.colorError }}>{label(state.error)}</div>}
    </div>
  </Modal>;
}

const notice = (content: string) => <span className={styles.packageNotice}>{content}</span>;

export function useAppManagement(ws: Workspace) {
  const [notifications, holder] = message.useMessage({ maxCount: 1 });
  const [task, setTask] = useState<PackageTask>();
  const picker = useRef<HTMLInputElement>(null);
  const picked = useRef<PackageTarget>();
  const target = targetFor(ws);
  const ready = !ws.catalog.loading && !ws.catalog.error && ws.device?.status === 'online';
  const unavailable = ready && ws.catalog.user == null
    ? label(ws.catalog.user === undefined ? 'manageAppsUpdate' : 'unavailable') : undefined;
  const choose = (file?: File) => {
    const original = picked.current;
    picked.current = undefined;
    if (!file || !original) return;
    const issue = sameTarget(ws, original) ? apkIssue(file) : 'unavailable';
    if (issue) void notifications.error(notice(label(issue)));
    else setTask({ ...original, file });
  };
  const success = () => {
    if (!task) return;
    const content = 'app' in task ? label('uninstalled', { app: task.app.name }) : label('installed');
    void notifications.success(notice(content));
    setTask(undefined);
  };
  const button = <Tooltip title={unavailable ?? label('importApk')}>
    <Button disabled={!target} className={styles.importApk} icon={<FileUp size="1.18em" aria-hidden />}
      aria-label={label('importApk')} onClick={() => {
        notifications.destroy();
        picked.current = target;
        picker.current?.click();
      }}>
      APK
    </Button>
  </Tooltip>;
  const dialogs = <>
    {holder}
    <input hidden type="file" accept=".apk,application/vnd.android.package-archive" ref={picker}
      onChange={event => { choose(event.target.files?.[0]); event.target.value = ''; }} />
    {task && <PackageDialog ws={ws} task={task} close={() => setTask(undefined)} success={success} />}
  </>;
  return { button, dialogs, unavailable, enabled: !!target, uninstall: (app: AndroidApp) => {
    notifications.destroy();
    if (target && app.removable) setTask({ ...target, app });
  } };
}
