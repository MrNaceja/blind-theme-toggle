import { Activity, Folder, Layers, Plus, Search, Users } from "@keyline-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemSeparator,
  ItemTitle,
} from "@/components/ui/item";

const STATS = [
  { title: "Projects", value: "24", note: "+3 this month", icon: Folder },
  { title: "Members", value: "12", note: "2 pending invites", icon: Users },
  { title: "Deploys", value: "186", note: "98% succeeded", icon: Activity },
];

const PROJECTS = [
  { name: "Marketing site", owner: "Ana", updated: "2 hours ago", status: "Live" },
  { name: "Mobile app", owner: "Bruno", updated: "Yesterday", status: "Building" },
  { name: "Design system", owner: "Carla", updated: "3 days ago", status: "Live" },
  { name: "Internal tools", owner: "Diego", updated: "Last week", status: "Paused" },
] as const;

const STATUS_VARIANT = { Live: "default", Building: "secondary", Paused: "outline" } as const;

function DemoPage() {
  return (
    <div className="min-h-svh">
      <header className="flex h-14 items-center gap-6 border-b px-6">
        <div className="flex items-center gap-2 font-semibold">
          <Layers size={20} />
          Acme
        </div>
        <nav className="hidden gap-1 sm:flex">
          <Button variant="ghost">Overview</Button>
          <Button variant="ghost">Projects</Button>
          <Button variant="ghost">Team</Button>
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-8">
        {/* The cord hangs near the right edge of the top 180px: keep controls out of it. */}
        <div className="flex flex-col gap-1 pr-20 sm:pr-0">
          <h1 className="text-2xl font-semibold tracking-tight">Projects</h1>
          <p className="max-w-sm text-sm text-muted-foreground">
            Everything your team is building, in one place.
          </p>
        </div>

        <div className="flex max-w-md gap-2">
          <InputGroup className="min-w-0 flex-1">
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
            <InputGroupInput placeholder="Search projects" aria-label="Search projects" />
          </InputGroup>
          <Button>
            <Plus size={16} data-icon="inline-start" />
            New
          </Button>
        </div>

        <section className="grid gap-4 sm:grid-cols-3">
          {STATS.map(({ title, value, note, icon: Icon }) => (
            <Card key={title}>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  {title}
                  <Icon size={16} className="text-muted-foreground" />
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold">{value}</div>
                <CardDescription>{note}</CardDescription>
              </CardContent>
            </Card>
          ))}
        </section>

        <Card>
          <CardHeader title="Recent projects" description="Updated by your team this week." />
          <CardContent>
            <ItemGroup>
              {PROJECTS.map((project, index) => (
                <div key={project.name}>
                  {index > 0 && <ItemSeparator />}
                  <Item>
                    <ItemContent>
                      <ItemTitle>{project.name}</ItemTitle>
                      <ItemDescription>
                        {project.owner} · {project.updated}
                      </ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <Badge variant={STATUS_VARIANT[project.status]}>{project.status}</Badge>
                      <Button variant="outline" size="sm">
                        Open
                      </Button>
                    </ItemActions>
                  </Item>
                </div>
              ))}
            </ItemGroup>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

export { DemoPage };
