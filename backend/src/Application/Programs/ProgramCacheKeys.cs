namespace StudentFeeDueLedger.Application.Programs;

public static class ProgramCacheKeys
{
    public const string AllPrograms = "ledger:programs:all";
    public static readonly TimeSpan AllProgramsTtl = TimeSpan.FromMinutes(10);
}
