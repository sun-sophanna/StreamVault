import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Line, LineChart } from "recharts";
import { ThemeSwitcher } from "../../components/ThemeSwitcher";
import { useTheme } from "../settings/ThemeProvider";
import { Alert, AlertDescription, AlertTitle } from "../../components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "../../components/ui/alert-dialog";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { Badge } from "../../components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "../../components/ui/breadcrumb";
import { Button } from "../../components/ui/button";
import { Calendar } from "../../components/ui/calendar";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "../../components/ui/chart";
import { Checkbox } from "../../components/ui/checkbox";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "../../components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../../components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "../../components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu";
import { Field, FieldError, FieldLabel } from "../../components/ui/field";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "../../components/ui/pagination";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../../components/ui/popover";
import {
  Progress,
  ProgressLabel,
  ProgressValue,
} from "../../components/ui/progress";
import { ScrollArea } from "../../components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { Separator } from "../../components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "../../components/ui/sheet";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "../../components/ui/sidebar";
import { Skeleton } from "../../components/ui/skeleton";
import { Toaster } from "../../components/ui/sonner";
import { Switch } from "../../components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/ui/table";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../../components/ui/tabs";
import { Textarea } from "../../components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "../../components/ui/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../../components/ui/tooltip";

const sampleSchema = z.object({ name: z.string().min(2) });
type Sample = z.infer<typeof sampleSchema>;

export function UiTestPage() {
  const { t } = useTranslation("admin");
  const { resolved } = useTheme();
  const form = useForm<Sample>({
    resolver: zodResolver(sampleSchema),
    defaultValues: { name: "" },
  });
  const sample = [
    { day: t("uiTest.first"), value: 4 },
    { day: t("uiTest.second"), value: 8 },
    { day: t("uiTest.third"), value: 6 },
  ];
  const section = (name: string, children: React.ReactNode) => (
    <Card key={name} className="min-w-0">
      <CardHeader>
        <CardTitle>{name}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-3">
        {children}
      </CardContent>
    </Card>
  );
  return (
    <TooltipProvider>
      <main className="sv-admin-page space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold">{t("uiTest.title")}</h1>
            <p className="text-muted-foreground">
              {t("uiTest.description", { mode: t(`uiTest.${resolved}`) })}
            </p>
          </div>
          <ThemeSwitcher />
        </header>
        <div className="grid gap-4 lg:grid-cols-2">
          {section(
            t("uiTest.actions"),
            <>
              <Button onClick={() => toast.success(t("uiTest.saved"))}>
                {t("uiTest.button")}
              </Button>
              <Badge>{t("uiTest.badge")}</Badge>
              <ToggleGroup
                defaultValue={["one"]}
                aria-label={t("uiTest.toggleGroup")}
              >
                <ToggleGroupItem value="one">
                  {t("uiTest.first")}
                </ToggleGroupItem>
                <ToggleGroupItem value="two">
                  {t("uiTest.second")}
                </ToggleGroupItem>
              </ToggleGroup>
              <Tooltip>
                <TooltipTrigger render={<Button variant="outline" />}>
                  {t("uiTest.tooltip")}
                </TooltipTrigger>
                <TooltipContent>{t("uiTest.help")}</TooltipContent>
              </Tooltip>
            </>,
          )}
          {section(
            t("uiTest.form"),
            <form
              className="w-full space-y-3"
              onSubmit={form.handleSubmit(() =>
                toast.success(t("uiTest.saved")),
              )}
            >
              <Controller
                name="name"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="ui-name">
                      {t("uiTest.name")}
                    </FieldLabel>
                    <Input
                      {...field}
                      id="ui-name"
                      aria-invalid={fieldState.invalid}
                      placeholder={t("uiTest.name")}
                    />
                    {fieldState.invalid && (
                      <FieldError errors={[fieldState.error]} />
                    )}
                  </Field>
                )}
              />
              <Field>
                <Label htmlFor="ui-notes">{t("uiTest.notes")}</Label>
                <Textarea id="ui-notes" placeholder={t("uiTest.notes")} />
              </Field>
              <div className="flex items-center gap-2">
                <Checkbox id="ui-check" />
                <Label htmlFor="ui-check">{t("uiTest.checkbox")}</Label>
              </div>
              <div className="flex items-center gap-2">
                <Switch id="ui-switch" />
                <Label htmlFor="ui-switch">{t("uiTest.switch")}</Label>
              </div>
              <Select defaultValue="one">
                <SelectTrigger aria-label={t("uiTest.select")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="one">{t("uiTest.first")}</SelectItem>
                  <SelectItem value="two">{t("uiTest.second")}</SelectItem>
                </SelectContent>
              </Select>
              <Button type="submit">{t("uiTest.submit")}</Button>
            </form>,
          )}
          {section(
            t("uiTest.navigation"),
            <>
              <Tabs defaultValue="one" className="w-full">
                <TabsList>
                  <TabsTrigger value="one">{t("uiTest.first")}</TabsTrigger>
                  <TabsTrigger value="two">{t("uiTest.second")}</TabsTrigger>
                </TabsList>
                <TabsContent value="one">
                  {t("uiTest.firstContent")}
                </TabsContent>
                <TabsContent value="two">
                  {t("uiTest.secondContent")}
                </TabsContent>
              </Tabs>
              <Breadcrumb>
                <BreadcrumbList>
                  <BreadcrumbItem>{t("uiTest.first")}</BreadcrumbItem>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    <BreadcrumbPage>{t("uiTest.second")}</BreadcrumbPage>
                  </BreadcrumbItem>
                </BreadcrumbList>
              </Breadcrumb>
              <Pagination>
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      href="#ui-pagination"
                      aria-label={t("uiTest.previous")}
                    />
                  </PaginationItem>
                  <PaginationItem>
                    <PaginationLink href="#ui-pagination" isActive>
                      1
                    </PaginationLink>
                  </PaginationItem>
                  <PaginationItem>
                    <PaginationNext
                      href="#ui-pagination"
                      aria-label={t("uiTest.next")}
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </>,
          )}
          {section(
            t("uiTest.overlays"),
            <>
              <Dialog>
                <DialogTrigger render={<Button variant="outline" />}>
                  {t("uiTest.dialog")}
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{t("uiTest.dialog")}</DialogTitle>
                    <DialogDescription>
                      {t("uiTest.overlayContent")}
                    </DialogDescription>
                  </DialogHeader>
                </DialogContent>
              </Dialog>
              <Sheet>
                <SheetTrigger render={<Button variant="outline" />}>
                  {t("uiTest.sheet")}
                </SheetTrigger>
                <SheetContent>
                  <SheetHeader>
                    <SheetTitle>{t("uiTest.sheet")}</SheetTitle>
                    <SheetDescription>
                      {t("uiTest.overlayContent")}
                    </SheetDescription>
                  </SheetHeader>
                </SheetContent>
              </Sheet>
              <Drawer>
                <DrawerTrigger render={<Button variant="outline" />}>
                  {t("uiTest.drawer")}
                </DrawerTrigger>
                <DrawerContent>
                  <DrawerHeader>
                    <DrawerTitle>{t("uiTest.drawer")}</DrawerTitle>
                    <DrawerDescription>
                      {t("uiTest.overlayContent")}
                    </DrawerDescription>
                  </DrawerHeader>
                </DrawerContent>
              </Drawer>
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="outline" />}>
                  {t("uiTest.dropdown")}
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem>{t("uiTest.first")}</DropdownMenuItem>
                  <DropdownMenuItem>{t("uiTest.second")}</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Popover>
                <PopoverTrigger render={<Button variant="outline" />}>
                  {t("uiTest.popover")}
                </PopoverTrigger>
                <PopoverContent>{t("uiTest.overlayContent")}</PopoverContent>
              </Popover>
              <AlertDialog>
                <AlertDialogTrigger render={<Button variant="outline" />}>
                  {t("uiTest.alertDialog")}
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>
                      {t("uiTest.alertDialog")}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      {t("uiTest.overlayContent")}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{t("uiTest.cancel")}</AlertDialogCancel>
                    <AlertDialogAction>{t("uiTest.confirm")}</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </>,
          )}
          {section(
            t("uiTest.data"),
            <>
              <Avatar>
                <AvatarFallback>SV</AvatarFallback>
              </Avatar>
              <Card>
                <CardHeader>
                  <CardTitle>{t("uiTest.card")}</CardTitle>
                  <CardDescription>
                    {t("uiTest.cardDescription")}
                  </CardDescription>
                </CardHeader>
              </Card>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("uiTest.name")}</TableHead>
                    <TableHead>{t("uiTest.value")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell>{t("uiTest.first")}</TableCell>
                    <TableCell>4</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
              <Skeleton className="h-5 w-32" />
              <Separator />
              <ScrollArea className="h-20 w-full rounded-md border p-2">
                <div>
                  {[1, 2, 3, 4].map((value) => (
                    <p key={value}>{t("uiTest.row", { value })}</p>
                  ))}
                </div>
              </ScrollArea>
              <Progress value={60} className="w-full">
                <ProgressLabel>{t("uiTest.progress")}</ProgressLabel>
                <ProgressValue />
              </Progress>
            </>,
          )}
          {section(
            t("uiTest.search"),
            <Command className="w-full border">
              <CommandInput placeholder={t("uiTest.searchPlaceholder")} />
              <CommandList>
                <CommandEmpty>{t("uiTest.empty")}</CommandEmpty>
                <CommandGroup>
                  <CommandItem>{t("uiTest.first")}</CommandItem>
                  <CommandItem>{t("uiTest.second")}</CommandItem>
                </CommandGroup>
              </CommandList>
            </Command>,
          )}
          {section(
            t("uiTest.calendar"),
            <Calendar mode="single" className="rounded-md border" />,
          )}
          {section(
            t("uiTest.chart"),
            <ChartContainer
              className="w-full"
              config={{
                value: { label: t("uiTest.value"), color: "var(--chart-1)" },
              }}
            >
              <LineChart data={sample}>
                <ChartTooltip content={<ChartTooltipContent />} />
                <Line
                  dataKey="value"
                  type="monotone"
                  stroke="var(--color-value)"
                />
              </LineChart>
            </ChartContainer>,
          )}
          {section(
            t("uiTest.alert"),
            <Alert>
              <AlertTitle>{t("uiTest.alert")}</AlertTitle>
              <AlertDescription>{t("uiTest.help")}</AlertDescription>
            </Alert>,
          )}
          {section(
            t("uiTest.sidebar"),
            <SidebarProvider className="min-h-48 w-full overflow-hidden rounded-md border">
              <Sidebar collapsible="none" className="relative h-48">
                <SidebarContent>
                  <SidebarGroup>
                    <SidebarGroupLabel>{t("uiTest.sidebar")}</SidebarGroupLabel>
                    <SidebarGroupContent>
                      <SidebarMenu>
                        <SidebarMenuItem>
                          <SidebarMenuButton>
                            {t("uiTest.first")}
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      </SidebarMenu>
                    </SidebarGroupContent>
                  </SidebarGroup>
                </SidebarContent>
              </Sidebar>
              <SidebarInset className="min-w-0">
                <SidebarTrigger aria-label={t("uiTest.sidebar")} />
                <p className="p-3">{t("uiTest.secondContent")}</p>
              </SidebarInset>
            </SidebarProvider>,
          )}
        </div>
        <Toaster />
      </main>
    </TooltipProvider>
  );
}
