using Avalonia;
using Avalonia.Headless;
using Avalonia.Input;
using Avalonia.Threading;
using OnlyNho;
using static OnlyNho.UI;

AppBuilder.Configure<App>().UseSkia().UseHeadless(new AvaloniaHeadlessPlatformOptions { UseHeadlessDrawing = false })
    .WithInterFont().SetupWithoutStarting();
string output = Path.GetFullPath(args.Length == 0 ? "artifacts" : args[0]);
Directory.CreateDirectory(output);
var w = new Studio(null) { Width = 1440, Height = 900 };
w.Show();
void Pump()
{
    Dispatcher.UIThread.RunJobs();
    AvaloniaHeadlessPlatform.ForceRenderTimerTick();
    Dispatcher.UIThread.RunJobs();
}
void Shot(string name)
{
    Pump();
    using var frame = w.CaptureRenderedFrame() ?? throw new Exception("Missing Skia frame");
    frame.Save(Path.Combine(output, name + ".png"));
}
Pump();
Reduced = true;
var b = w.Pad.Board;
var source = Document.Decode(File.ReadAllBytes(Path.Combine(AppContext.BaseDirectory, "whiteboard.mambo-board")));
var area = Item.Extent(source);
const string green = "#68E6C0", blue = "#8AC9FF", yellow = "#FFD070", white = "#E3EAF5", purple = "#BBA7FF";
Item[] Drawing(double left, double top, double width)
{
    double scale = width / area.Width;
    var m = Matrix.CreateTranslation(-area.X, -area.Y) * Matrix.CreateScale(scale, scale) * Matrix.CreateTranslation(left, top);
    return source.Select(i => i.Apply(m)).ToArray();
}
Item Text(string s, double x, double y, int size, string color) => Ink.FitText(Ink.NewText(s, color) with { X = x, Y = y, FontSize = size });
Item Table(double x, double y, double width, int cols) => new() { Kind = "table", Rows = 2, Columns = cols, Width = width, Height = 128, X = x, Y = y, LineWidth = 2, Color = blue };
void Show(Item[] items)
{
    b.History.Load(items);
    b.Choose(Tool.Pen);
    b.SetView(View.Default);
    b.Tone = "gold";
    b.Refresh();
    Pump();
}
var scene = Drawing(215, 40, 980).ToList();
scene.Add(Table(112, 438, 515, 7));
string[][] values = [["i", "0", "1", "2", "3", "4", "5"], ["Fᵢ", "0", "1", "1", "2", "3", "5"]];
for (int row = 0; row < 2; row++)
    for (int col = 0; col < 7; col++)
    {
        var n = Text(values[row][col], 0, 0, 27, col == 0 ? yellow : row == 0 ? white : green);
        scene.Add(n with { X = 112 + (col + .5) * 515 / 7 - n.Width / 2, Y = 438 + (row + .5) * 64 - n.Height / 2 });
    }
scene.Add(Text("for (int i = 2; i <= n; ++i) {", 713, 434, 26, purple));
scene.Add(Text("    f[i] = f[i-1] + f[i-2];", 713, 482, 26, green));
scene.Add(Text("}", 713, 530, 26, purple));
Show(scene.ToArray());
Shot("whiteboard");
var nodes = new Node[] { new("1", new(90, 250), true, green), new("2", new(245, 116), true, green), new("3", new(245, 384), true, blue), new("4", new(381, 250), true, green), new("5", new(515, 116), true, purple), new("6", new(515, 384), true, green), new("7", new(670, 250), true, green) };
var edges = new Edge[] { new("1", "2", "2", green), new("1", "3", "6"), new("2", "4", "1", green), new("2", "5", "7"), new("3", "4", "3"), new("3", "6", "5"), new("4", "5", "5"), new("4", "6", "2", green), new("5", "7", "4"), new("6", "7", "3", green) };
void GraphScene(bool data)
{
    w.Network.Restore(new GraphState(nodes, edges, false, null, "", false, new View(data ? -105 : 0, 0, 1), 760, 480, GraphMode.Move, data));
    w.Network.Graph.Refresh(true);
    Pump();
}
w.Select(1);
Pump();
GraphScene(true);
Shot("graph");
w.Select(2);
Pump();
GraphScene(false);
Show([.. Drawing(50, 66, 600), Text("Dijkstra  ·  1 → 7", 62, 327, 32, yellow), Text("1 → 2 → 4 → 6 → 7", 62, 402, 39, green), Text("d[7] = 2 + 1 + 2 + 3 = 8", 62, 493, 29, white)]);
Shot("workspace");
w.Select(0);
Pump();
Show([Text("1 + 2 + ⋯ + n", 490, 65, 52, blue), Text("= n(n + 1) / 2", 490, 146, 52, green)]);
b.Edit(Text("∀ n ∈ ℕ", 490, 233, 35, yellow));
Pump();
w.KeyPress(Key.M, RawInputModifiers.Control, PhysicalKey.None, "");
w.KeyRelease(Key.M, RawInputModifiers.Control, PhysicalKey.None, "");
Pump();
Shot("math");
w.Close();
