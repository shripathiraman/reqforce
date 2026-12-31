import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Ban } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { PageContainer } from '@/components/shared/PageContainer';
import { PlainSelect } from '@/components/shared/PlainSelect';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ROLE_LABELS, USER_ROLES } from '@/config/constants';
import { useDebounce } from '@/hooks/useDebounce';
import { useJiraProjects } from '@/hooks/useJira';
import { useUsers, usersQuery } from '@/hooks/useUsers';
import { useAuth } from '@/providers/AuthProvider';
import { usersService } from '@/services/users.service';
import type { PeopleFilters, Person, UserRole } from '@/types/user.types';
import { getErrorMessage } from '@/utils/http';
import { AccessSheet } from './AccessSheet';
import { PasswordDialog } from './PasswordDialog';
import type { NewPassword } from './PasswordDialog';
import { PersonSheet } from './PersonSheet';
import { MEMBER_ROLES, describePerson, nameWithKey } from './wording';

const PAGE_SIZE = 20;
const ALL = 'all';

/** A person, and where they are in the list, counted from 1 */
interface Place {
  person: Person;
  position: number;
}

export function UsersPage() {
  return (
    <PageContainer
      title="User Management"
      description="Who can use Qyntra, and what each person can see."
    >
      <ErrorBoundary>
        <People />
      </ErrorBoundary>
    </PageContainer>
  );
}

function People() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState(ALL);
  const [project, setProject] = useState(ALL);
  const [access, setAccess] = useState(ALL);
  const [open, setOpen] = useState<Place | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  // In the address, because Connector Settings links here: the key of a project, or nothing yet
  const [address, setAddress] = useSearchParams();
  const accessTo = address.get('access');
  const [password, setPassword] = useState<NewPassword | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);

  const wanted = useDebounce(search.trim());
  const { data: projects = [] } = useJiraProjects();
  const filters: PeopleFilters = {
    page,
    pageSize: PAGE_SIZE,
    ...(wanted && { search: wanted }),
    ...(role !== ALL && { role: role as UserRole }),
    ...(project !== ALL && { project }),
    ...(access !== ALL && { active: access === 'active' }),
  };
  const queryClient = useQueryClient();
  const { data, isPending, isError, refetch } = useUsers(filters);
  const download = useMutation({
    mutationFn: usersService.exportCsv,
    onError: (error) => toast.error(getErrorMessage(error, 'The list could not be downloaded.')),
  });

  const filter = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPage(1);
  };
  const total = data?.total ?? 0;
  const mayChange = (person: Person) => isAdmin || MEMBER_ROLES.includes(person.role);

  const step = async (from: number, direction: 1 | -1) => {
    try {
      for (let position = from + direction; position >= 1 && position <= total; position += direction) {
        const wantedPage = Math.ceil(position / PAGE_SIZE);
        const people = await queryClient.fetchQuery({
          ...usersQuery({ ...filters, page: wantedPage }),
          staleTime: 60_000,
        });
        const person = people.data[(position - 1) % PAGE_SIZE];
        if (person && mayChange(person)) {
          setPage(wantedPage);
          setOpen({ person, position });
          return person;
        }
      }
      toast.info('There is nobody else that you may change.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'The next person could not be loaded.'));
    }
  };
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <section aria-label="People" className="rounded-xl border bg-card p-6">
      <div className="flex flex-wrap gap-2 sm:justify-end">
        <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate()}>
          Download list
        </Button>
        <Button variant="outline" onClick={() => setAddress({ access: '' })}>
          Give access to a project
        </Button>
        <Button ref={addButton} onClick={() => setIsAdding(true)}>
          Add a person
        </Button>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Input
          type="search"
          className="w-full sm:w-64"
          aria-label="Find a person"
          placeholder="Name or email"
          value={search}
          onChange={(event) => filter(setSearch)(event.target.value)}
        />
        <PlainSelect
          label="Role"
          className="w-36"
          value={role}
          options={[
            { value: ALL, label: 'All roles' },
            ...USER_ROLES.map((value) => ({ value, label: ROLE_LABELS[value] })),
          ]}
          onChange={filter(setRole)}
        />
        <PlainSelect
          label="Project"
          className="w-44"
          value={project}
          options={[
            { value: ALL, label: 'All projects' },
            ...projects.map(({ projectKey: key, projectName: name }) => ({
              value: key,
              label: nameWithKey(name, key),
            })),
          ]}
          onChange={filter(setProject)}
        />
        <PlainSelect
          label="Access"
          className="w-40"
          value={access}
          options={[
            { value: ALL, label: 'Any access' },
            { value: 'active', label: 'Active' },
            { value: 'blocked', label: 'Blocked' },
          ]}
          onChange={filter(setAccess)}
        />
      </div>

      {isPending && (
        <p role="status" className="mt-6 text-sm text-muted-foreground">
          Loading…
        </p>
      )}
      {isError && (
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            The people could not be loaded.
          </p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      )}
      {data && (
        <p role="status" className="mt-6 text-sm text-muted-foreground">
          {data.total === 0
            ? 'Nobody matches.'
            : `${data.total} ${data.total === 1 ? 'person' : 'people'}`}
        </p>
      )}
      <ul aria-label="People" className="mt-2 divide-y empty:hidden">
        {data?.data.map((person, index) => (
          <li key={person.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-x-3 break-words">
                <span className="font-medium">{person.name}</span>
                {person.status !== 'active' && (
                  <span className="flex items-center gap-1 text-sm text-red-700 dark:text-red-400">
                    <Ban className="h-4 w-4" aria-hidden />
                    Blocked
                  </span>
                )}
              </p>
              <p className="break-all text-sm text-muted-foreground">{person.email}</p>
              <p className="text-sm text-muted-foreground">{describePerson(person)}</p>
            </div>
            {mayChange(person) && (
              <Button
                variant="outline"
                aria-label={`Edit ${person.name}`}
                onClick={() =>
                  setOpen({ person, position: (page - 1) * PAGE_SIZE + index + 1 })
                }
              >
                Edit
              </Button>
            )}
          </li>
        ))}
      </ul>
      {lastPage > 1 && (
        <nav aria-label="Pages" className="mt-4 flex items-center justify-end gap-3 text-sm">
          <span>{`Page ${page} of ${lastPage}`}</span>
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= lastPage}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </nav>
      )}

      {open && (
        <PersonSheet
          person={open.person}
          steps={{
            position: open.position,
            total,
            onStep: (direction) => step(open.position, direction),
          }}
          isOwnAccount={open.person.id === user?.id}
          isAdmin={isAdmin}
          fallbackFocus={addButton}
          onPassword={setPassword}
          onClose={() => setOpen(null)}
        />
      )}
      {isAdding && (
        <PersonSheet
          isAdmin={isAdmin}
          fallbackFocus={addButton}
          onPassword={setPassword}
          onClose={() => setIsAdding(false)}
        />
      )}
      {accessTo !== null && (
        <AccessSheet
          initialProject={accessTo}
          fallbackFocus={addButton}
          onClose={() => setAddress({}, { replace: true })}
        />
      )}
      {password && (
        <PasswordDialog {...password} fallbackFocus={addButton} onClose={() => setPassword(null)} />
      )}
    </section>
  );
}
