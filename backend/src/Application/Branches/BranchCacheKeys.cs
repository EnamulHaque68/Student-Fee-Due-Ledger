namespace StudentFeeDueLedger.Application.Branches;

public static class BranchCacheKeys
{
    public const string AllBranches = "ledger:branches:all";
    public static readonly TimeSpan AllBranchesTtl = TimeSpan.FromMinutes(10);
}
