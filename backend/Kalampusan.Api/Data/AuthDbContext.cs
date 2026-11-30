using Kalampusan.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Kalampusan.Api.Data;

public sealed class AuthDbContext(DbContextOptions<AuthDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Role> Roles => Set<Role>();
    public DbSet<UserToken> UserTokens => Set<UserToken>();
    public DbSet<UserSession> UserSessions => Set<UserSession>();
    public DbSet<OrganizationRecord> Organizations => Set<OrganizationRecord>();
    public DbSet<OrganizationMembershipApproval> OrganizationMembershipApprovals => Set<OrganizationMembershipApproval>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Role>(entity =>
        {
            entity.ToTable("Role");
            entity.Property(role => role.Name).HasColumnName("RoleName").HasMaxLength(50).IsRequired();
            entity.HasIndex(role => role.Name).IsUnique();
        });

        modelBuilder.Entity<User>(entity =>
        {
            entity.ToTable("User");
            entity.Property(user => user.FirstName).HasMaxLength(100).IsRequired();
            entity.Property(user => user.LastName).HasMaxLength(100).IsRequired();
            entity.Property(user => user.StoredFullName).HasColumnName("FullName").HasMaxLength(100);
            entity.Property(user => user.Email).HasMaxLength(255).IsRequired();
            entity.Property(user => user.PasswordHash).HasMaxLength(255).IsRequired();
            entity.Property(user => user.AccountType).HasMaxLength(30).IsRequired();
            entity.Property(user => user.ProgramDepartment).HasMaxLength(150);
            entity.Property(user => user.Address).HasMaxLength(255);
            entity.Property(user => user.ContactNumber).HasMaxLength(30);
            entity.Property(user => user.CreatedAtUtc).HasColumnName("CreatedAt");
            entity.Property(user => user.UpdatedAtUtc).HasColumnName("UpdatedAt");
            entity.Property(user => user.TermsAcceptedAtUtc).HasColumnName("TermsAcceptedAt");
            entity.HasIndex(user => user.Email).IsUnique();
            entity.HasOne(user => user.Role).WithMany(role => role.Users).HasForeignKey(user => user.RoleId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<UserToken>(entity =>
        {
            entity.ToTable("UserToken");
            entity.HasKey(token => token.UserTokenId);
            entity.Property(token => token.CreatedAtUtc).HasColumnName("CreatedAt");
            entity.Property(token => token.ExpiresAtUtc).HasColumnName("ExpiresAt");
            entity.Property(token => token.UsedAtUtc).HasColumnName("UsedAt");
            entity.Property(token => token.TokenHash).HasMaxLength(255).IsRequired();
            entity.Property(token => token.TokenType).HasMaxLength(30).IsRequired();
            entity.HasIndex(token => token.TokenHash).IsUnique();
            entity.HasIndex(token => new { token.UserId, token.TokenType, token.UsedAtUtc });
            entity.HasOne(token => token.User).WithMany(user => user.Tokens).HasForeignKey(token => token.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<UserSession>(entity =>
        {
            entity.ToTable("UserSession");
            entity.HasKey(session => session.UserSessionId);
            entity.Property(session => session.UserSessionId).HasColumnName("SessionId");
            entity.Property(session => session.CreatedAtUtc).HasColumnName("CreatedAt");
            entity.Property(session => session.ExpiresAtUtc).HasColumnName("ExpiresAt");
            entity.Property(session => session.LastUsedAtUtc).HasColumnName("LastUsedAt");
            entity.Property(session => session.RevokedAtUtc).HasColumnName("RevokedAt");
            entity.Property(session => session.UserAgent).HasMaxLength(500);
            entity.Property(session => session.RefreshTokenHash).HasMaxLength(255).IsRequired();
            entity.HasIndex(session => session.RefreshTokenHash).IsUnique();
            entity.HasOne(session => session.User).WithMany(user => user.Sessions).HasForeignKey(session => session.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<OrganizationRecord>(entity =>
        {
            entity.ToTable("Organization");
            entity.HasKey(organization => organization.OrganizationId);
            entity.Property(organization => organization.OrganizationName).HasMaxLength(150).IsRequired();
            entity.HasOne(organization => organization.Adviser).WithMany().HasForeignKey(organization => organization.AdviserUserId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<OrganizationMembershipApproval>(entity =>
        {
            entity.ToTable("OrganizationMembershipApproval");
            entity.HasKey(membership => membership.MembershipRequestId);
            entity.Property(membership => membership.RequestedRole).HasMaxLength(20).IsRequired();
            entity.Property(membership => membership.Status).HasMaxLength(20).IsRequired();
            entity.Property(membership => membership.AdviserNote).HasMaxLength(500);
            entity.Property(membership => membership.RequestedAtUtc).HasColumnType("datetime2");
            entity.Property(membership => membership.ReviewedAtUtc).HasColumnType("datetime2");
            entity.HasIndex(membership => new { membership.OrganizationId, membership.StudentUserId, membership.Status });
            entity.HasIndex(membership => new { membership.OrganizationId, membership.StudentUserId })
                .IsUnique().HasFilter("[Status] IN ('Pending', 'Active')");
            entity.HasIndex(membership => membership.OrganizationId)
                .IsUnique().HasFilter("[Status] = 'Active' AND [RequestedRole] IN ('Leader', 'President')");
            entity.HasOne(membership => membership.Organization).WithMany().HasForeignKey(membership => membership.OrganizationId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(membership => membership.Student).WithMany().HasForeignKey(membership => membership.StudentUserId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(membership => membership.ReviewedBy).WithMany().HasForeignKey(membership => membership.ReviewedByUserId).OnDelete(DeleteBehavior.Restrict);
        });
    }
}
