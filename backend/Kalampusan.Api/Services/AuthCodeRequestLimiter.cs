using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Kalampusan.Api.Services;

/// <summary>
/// Limits verification and password-reset code emails per normalized address and purpose.
/// The application also applies its existing per-IP authentication rate limit.
/// </summary>
public sealed class AuthCodeRequestLimiter
{
    private static readonly TimeSpan Window = TimeSpan.FromMinutes(3);
    private static readonly TimeSpan Cooldown = TimeSpan.FromMinutes(10);
    private const int RequestLimit = 3;
    private const int MaximumTrackedAddresses = 4096;
    private readonly string _stateFilePath;

    private readonly object _gate = new();
    private readonly Dictionary<string, RequestState> _states = new(StringComparer.Ordinal);

    public AuthCodeRequestLimiter(IWebHostEnvironment environment)
    {
        _stateFilePath = Path.Combine(environment.ContentRootPath, "App_Data", "auth-code-request-limits.json");
        LoadState();
    }

    /// <summary>
    /// Records an attempted code email. The first three requests in a rolling three-minute
    /// window are allowed; after the third, further requests are denied for ten minutes.
    /// </summary>
    public bool TryRecordRequest(string email, string purpose, out TimeSpan retryAfter)
    {
        var normalizedEmail = email.Trim().ToUpperInvariant();
        var emailHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(normalizedEmail)));
        var key = $"{purpose}:{emailHash}";
        var now = DateTimeOffset.UtcNow;

        lock (_gate)
        {
            if (!_states.TryGetValue(key, out var state))
            {
                RemoveExpiredStates(now);
                if (_states.Count >= MaximumTrackedAddresses)
                {
                    retryAfter = TimeSpan.FromMinutes(1);
                    return false;
                }
                state = new RequestState();
                _states[key] = state;
            }

            if (state.BlockedUntilUtc > now)
            {
                retryAfter = state.BlockedUntilUtc - now;
                return false;
            }

            state.BlockedUntilUtc = default;
            while (state.Requests.TryPeek(out var requestTime) && now - requestTime >= Window)
                state.Requests.Dequeue();

            state.Requests.Enqueue(now);
            if (state.Requests.Count == RequestLimit)
                state.BlockedUntilUtc = now.Add(Cooldown);

            if (_states.Count > MaximumTrackedAddresses)
                RemoveExpiredStates(now);

            PersistState();

            retryAfter = TimeSpan.Zero;
            return true;
        }
    }

    private void RemoveExpiredStates(DateTimeOffset now)
    {
        foreach (var key in _states
            .Where(pair => pair.Value.BlockedUntilUtc <= now
                && (!pair.Value.Requests.TryPeek(out var oldest) || now - oldest >= Window))
            .Select(pair => pair.Key)
            .ToArray())
        {
            _states.Remove(key);
        }
    }

    private void LoadState()
    {
        if (!File.Exists(_stateFilePath)) return;
        var info = new FileInfo(_stateFilePath);
        if (info.Length > 2_000_000)
            throw new InvalidDataException("Persisted authentication request limits exceed the expected size.");

        var persisted = JsonSerializer.Deserialize<Dictionary<string, PersistedRequestState>>(File.ReadAllText(_stateFilePath));
        if (persisted is null) return;

        var now = DateTimeOffset.UtcNow;
        foreach (var (key, value) in persisted.Take(MaximumTrackedAddresses))
        {
            var state = new RequestState { BlockedUntilUtc = value.BlockedUntilUtc };
            foreach (var requestTime in value.Requests.TakeLast(RequestLimit))
                if (now - requestTime < Window) state.Requests.Enqueue(requestTime);
            if (state.BlockedUntilUtc > now || state.Requests.Count > 0)
                _states[key] = state;
        }
    }

    private void PersistState()
    {
        var directory = Path.GetDirectoryName(_stateFilePath)!;
        Directory.CreateDirectory(directory);
        var persisted = _states.ToDictionary(
            pair => pair.Key,
            pair => new PersistedRequestState { Requests = pair.Value.Requests.ToArray(), BlockedUntilUtc = pair.Value.BlockedUntilUtc },
            StringComparer.Ordinal);
        var temporaryPath = $"{_stateFilePath}.{Guid.NewGuid():N}.tmp";
        try
        {
            File.WriteAllText(temporaryPath, JsonSerializer.Serialize(persisted));
            File.Move(temporaryPath, _stateFilePath, overwrite: true);
        }
        finally
        {
            if (File.Exists(temporaryPath)) File.Delete(temporaryPath);
        }
    }

    private sealed class RequestState
    {
        public Queue<DateTimeOffset> Requests { get; } = new();
        public DateTimeOffset BlockedUntilUtc { get; set; }
    }

    private sealed class PersistedRequestState
    {
        public PersistedRequestState() { }

        public DateTimeOffset[] Requests { get; set; } = [];
        public DateTimeOffset BlockedUntilUtc { get; set; }
    }
}
