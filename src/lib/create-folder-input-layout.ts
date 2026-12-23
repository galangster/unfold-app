import { Size } from '@/constants/spacing';

export function getCreateFolderInputLayout() {
  return {
    height: Size.large,
    paddingVertical: 0,
    textAlignVertical: 'center' as const,
  };
}
