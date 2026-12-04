export const DELETE_ALL_CONFIRM_TITLE = 'Tüm bildirimler silinsin mi?';
export const DELETE_ALL_CONFIRM_MESSAGE =
  'Bu işlem tüm bildirimlerinizi kalıcı olarak silecektir. Bu işlem geri alınamaz.';
export const DELETE_ALL_CANCEL_LABEL = 'Vazgeç';
export const DELETE_ALL_CONFIRM_LABEL = 'Tümünü Sil';
export const DELETE_ALL_SUCCESS_MESSAGE = 'Tüm bildirimler silindi.';

export interface DeleteAllConfirmDialogButton {
  text: string;
  style?: 'cancel' | 'destructive' | 'default';
  onPress?: () => void;
}

export interface DeleteAllWorkflowDeps {
  hasNotifications: boolean;
  isBusy: boolean;
  showConfirm: (
    title: string,
    message: string,
    buttons: DeleteAllConfirmDialogButton[]
  ) => void;
  executeDeleteAll: () => Promise<unknown>;
  setBusy: (busy: boolean) => void;
  onSuccess: (message: string) => void;
  onError: (err: unknown) => void;
}

export function requestDeleteAllNotifications(deps: DeleteAllWorkflowDeps): void {
  if (!deps.hasNotifications || deps.isBusy) {
    return;
  }

  deps.showConfirm(DELETE_ALL_CONFIRM_TITLE, DELETE_ALL_CONFIRM_MESSAGE, [
    {
      text: DELETE_ALL_CANCEL_LABEL,
      style: 'cancel',
    },
    {
      text: DELETE_ALL_CONFIRM_LABEL,
      style: 'destructive',
      onPress: () => {
        void (async () => {
          deps.setBusy(true);
          try {
            await deps.executeDeleteAll();
            deps.onSuccess(DELETE_ALL_SUCCESS_MESSAGE);
          } catch (err) {
            deps.onError(err);
          } finally {
            deps.setBusy(false);
          }
        })();
      },
    },
  ]);
}
