import { useId, useState } from 'react';
import type { FormEvent, RefObject } from 'react';
import { toast } from 'sonner';
import { CheckList } from '@/components/shared/CheckList';
import { DiscardDialog } from '@/components/shared/DiscardDialog';
import { PlainSelect } from '@/components/shared/PlainSelect';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { ROLE_LABELS } from '@/config/constants';
import { useJiraProjects, useProjectPeople } from '@/hooks/useJira';
import { useUpdateProject } from '@/hooks/useJiraMutations';
import { useReturnFocus } from '@/hooks/useReturnFocus';
import { getErrorMessage } from '@/utils/http';
import { nameWithKey } from './wording';

interface Props {
  /** The key of the project to start with */
  initialProject: string;
  fallbackFocus: RefObject<HTMLElement | null>;
  onClose: () => void;
}

/** One project, many people. The panel of a person has the opposite. */
export function AccessSheet({ initialProject, fallbackFocus, onClose }: Props) {
  const id = useId();
  const returnFocus = useReturnFocus(fallbackFocus);
  const projects = useJiraProjects();
  const people = useProjectPeople();
  const update = useUpdateProject();
  const [key, setKey] = useState(initialProject);
  // Null until someone changes it, because the people load later
  const [changed, setChanged] = useState<string[] | null>(null);
  const [next, setNext] = useState<(() => void) | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const project = projects.data?.find(({ projectKey }) => projectKey === key);
  const ticked =
    changed ??
    (people.data ?? []).filter((person) => person.projects.includes(key)).map(({ id: user }) => user);
  const failed = projects.isError ? 'projects' : people.isError ? 'people' : null;

  const leave = (action: () => void) => (changed ? setNext(() => action) : action());
  const choose = (value: string) =>
    leave(() => {
      setKey(value);
      setChanged(null);
      setProblem(null);
    });

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!project) return;
    setProblem(null);
    try {
      await update.mutateAsync({ key, payload: { memberIds: ticked } });
      toast.success(`Access to ${project.projectName} saved`);
      onClose();
    } catch (error) {
      setProblem(getErrorMessage(error, 'The access could not be saved.'));
    }
  };

  return (
    <>
      <Sheet open onOpenChange={(open) => !open && leave(onClose)}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg" {...returnFocus}>
          <header className="border-b px-6 py-5 pr-12">
            <SheetTitle>Give access to a project</SheetTitle>
            <SheetDescription className="mt-1">
              Admins and lead BAs see every project, so they are not in this list.
            </SheetDescription>
          </header>
          <form
            id={`${id}-form`}
            onSubmit={save}
            className="flex-1 space-y-8 overflow-y-auto px-6 py-6"
          >
            <div>
              <Label htmlFor={`${id}-project`}>Project</Label>
              <PlainSelect
                id={`${id}-project`}
                className="mt-2"
                value={project ? key : ''}
                placeholder="Choose a project"
                options={(projects.data ?? []).map(({ projectKey, projectName }) => ({
                  value: projectKey,
                  label: nameWithKey(projectName, projectKey),
                }))}
                onChange={choose}
              />
            </div>
            {failed && (
              <p role="alert" className="text-sm text-red-700 dark:text-red-400">
                The {failed} could not be loaded. Close this panel and try again.
              </p>
            )}
            {project && people.isSuccess && (
              <div>
                <CheckList
                  key={key}
                  legend="People"
                  hint={
                    people.data.length
                      ? 'Tick everyone who may see its tickets. Untick to take access away.'
                      : 'There are no BA / QAs or viewers yet.'
                  }
                  options={people.data.map((person) => ({
                    value: person.id,
                    label: person.name || person.email,
                    hint: `${ROLE_LABELS[person.role]}, ${person.email}`,
                  }))}
                  selected={ticked}
                  onChange={setChanged}
                />
                <p className="mt-3 text-sm">
                  {ticked.length} {ticked.length === 1 ? 'person' : 'people'} ticked
                </p>
              </div>
            )}
          </form>
          <footer className="space-y-3 border-t px-6 py-4">
            {problem && (
              <p role="alert" className="text-sm text-red-700 dark:text-red-400">
                {problem}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => leave(onClose)}>
                Cancel
              </Button>
              <Button
                type="submit"
                form={`${id}-form`}
                disabled={!project || !people.isSuccess || update.isPending}
              >
                {update.isPending ? 'Saving…' : 'Save'}
              </Button>
            </div>
          </footer>
        </SheetContent>
      </Sheet>
      <DiscardDialog next={next} onAnswered={() => setNext(null)} />
    </>
  );
}
