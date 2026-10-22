'use client';

type MutationOptions<Surface extends string = string> = {
  surface?: Surface;
  errorMessage: string;
  clearSurface?: (surface: Surface) => void;
  setSurfaceError?: (surface: Surface, message: string) => void;
};

type UseWorkManagementActionsProps = {
  setPending: (pending: boolean) => void;
  setPageError: (message: string | null) => void;
};

export function useWorkManagementActions({ setPending, setPageError }: UseWorkManagementActionsProps) {
  async function runMutation<T, Surface extends string = string>(operation: () => Promise<T>, options: MutationOptions<Surface>): Promise<T | undefined> {
    setPending(true);
    if (options.surface && options.clearSurface) options.clearSurface(options.surface);
    try {
      return await operation();
    } catch (error) {
      const message = error instanceof Error ? error.message : options.errorMessage;
      if (options.surface && options.setSurfaceError) options.setSurfaceError(options.surface, message);
      else setPageError(message);
      return undefined;
    } finally {
      setPending(false);
    }
  }

  return { runMutation };
}
