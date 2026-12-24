import {
  deleteDoc as rawDeleteDoc,
  setDoc as rawSetDoc,
  updateDoc as rawUpdateDoc,
  type DocumentData,
  type DocumentReference,
  type SetOptions,
  type UpdateData,
  type WithFieldValue,
} from 'firebase/firestore';
import {
  buildWriteSuccessMessage,
  notifyError,
  notifySuccess,
  shouldNotifyWriteSuccess,
} from './feedbackToast';

export async function setDoc<AppModelType, DbModelType extends DocumentData>(
  reference: DocumentReference<AppModelType, DbModelType>,
  data: WithFieldValue<AppModelType>,
  options?: SetOptions,
): Promise<void> {
  try {
    if (options !== undefined) {
      await rawSetDoc(reference, data as never, options);
    } else {
      await rawSetDoc(reference, data);
    }
    if (shouldNotifyWriteSuccess(reference.path, data)) {
      notifySuccess(buildWriteSuccessMessage('set', reference.path, data));
    }
  } catch (err) {
    notifyError(err, 'Save Failed');
    throw err;
  }
}

export async function updateDoc<AppModelType, DbModelType extends DocumentData>(
  reference: DocumentReference<AppModelType, DbModelType>,
  data: UpdateData<DbModelType>,
): Promise<void> {
  try {
    await rawUpdateDoc(reference, data);
    if (shouldNotifyWriteSuccess(reference.path, data)) {
      notifySuccess(buildWriteSuccessMessage('update', reference.path, data));
    }
  } catch (err) {
    notifyError(err, 'Update Failed');
    throw err;
  }
}

export async function deleteDoc<AppModelType, DbModelType extends DocumentData>(
  reference: DocumentReference<AppModelType, DbModelType>,
): Promise<void> {
  try {
    await rawDeleteDoc(reference);
    if (shouldNotifyWriteSuccess(reference.path)) {
      notifySuccess(buildWriteSuccessMessage('delete', reference.path), 'Deleted Successfully');
    }
  } catch (err) {
    notifyError(err, 'Delete Failed');
    throw err;
  }
}
