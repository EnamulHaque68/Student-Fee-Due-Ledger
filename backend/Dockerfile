FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src

COPY src/Domain/StudentFeeDueLedger.Domain.csproj src/Domain/
COPY src/Application/StudentFeeDueLedger.Application.csproj src/Application/
COPY src/Infrastructure/StudentFeeDueLedger.Infrastructure.csproj src/Infrastructure/
COPY src/API/StudentFeeDueLedger.API.csproj src/API/
RUN dotnet restore src/API/StudentFeeDueLedger.API.csproj

COPY src/ src/
RUN dotnet publish src/API/StudentFeeDueLedger.API.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app

ENV ASPNETCORE_ENVIRONMENT=Production
EXPOSE 8080

COPY --from=build /app/publish .
ENTRYPOINT ["dotnet", "StudentFeeDueLedger.API.dll"]
