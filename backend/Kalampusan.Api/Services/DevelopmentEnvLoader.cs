namespace Kalampusan.Api.Services;

/// <summary>
/// Loads the repository-root .env file for local Development runs without
/// adding a dotenv package. Host-provided environment variables take priority.
/// </summary>
internal static class DevelopmentEnvLoader
{
    public static void Load()
    {
        var directory = new DirectoryInfo(Environment.CurrentDirectory);
        while (directory is not null)
        {
            var path = Path.Combine(directory.FullName, ".env");
            if (File.Exists(path))
            {
                foreach (var line in File.ReadLines(path))
                {
                    var entry = line.Trim();
                    if (entry.Length == 0 || entry.StartsWith('#')) continue;

                    var separator = entry.IndexOf('=');
                    if (separator < 1) continue;

                    var name = entry[..separator].Trim();
                    var value = entry[(separator + 1)..].Trim();
                    if (value.Length >= 2 && ((value[0] == '"' && value[^1] == '"') || (value[0] == '\'' && value[^1] == '\'')))
                        value = value[1..^1];

                    if (name.Length > 0 && value.Length > 0 && Environment.GetEnvironmentVariable(name) is null)
                        Environment.SetEnvironmentVariable(name, value);
                }
                return;
            }

            directory = directory.Parent;
        }
    }
}
