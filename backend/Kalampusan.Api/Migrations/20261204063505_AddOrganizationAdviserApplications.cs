using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Kalampusan.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddOrganizationAdviserApplications : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_OrganizationMembership_Role')
                    ALTER TABLE dbo.OrganizationMembership DROP CONSTRAINT CK_OrganizationMembership_Role;
                IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_OrganizationMembership_Status')
                    ALTER TABLE dbo.OrganizationMembership DROP CONSTRAINT CK_OrganizationMembership_Status;

                ALTER TABLE dbo.OrganizationMembership ADD CONSTRAINT CK_OrganizationMembership_Role
                    CHECK (MembershipRole IN (N'President', N'Vice President', N'Adviser'));
                ALTER TABLE dbo.OrganizationMembership ADD CONSTRAINT CK_OrganizationMembership_Status
                    CHECK (MembershipStatus IN (N'Pending', N'Active', N'Approved', N'Rejected', N'Revoked'));
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_OrganizationMembership_Role')
                    ALTER TABLE dbo.OrganizationMembership DROP CONSTRAINT CK_OrganizationMembership_Role;
                IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_OrganizationMembership_Status')
                    ALTER TABLE dbo.OrganizationMembership DROP CONSTRAINT CK_OrganizationMembership_Status;

                ALTER TABLE dbo.OrganizationMembership ADD CONSTRAINT CK_OrganizationMembership_Role
                    CHECK (MembershipRole IN (N'President', N'Vice President'));
                ALTER TABLE dbo.OrganizationMembership ADD CONSTRAINT CK_OrganizationMembership_Status
                    CHECK (MembershipStatus IN (N'Pending', N'Active', N'Rejected', N'Revoked'));
                """);
        }
    }
}
